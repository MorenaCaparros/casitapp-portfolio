-- Migración 26: endurecimiento antes de publicar (revisión de seguridad del 2026-11-28).
--  * Un hogar con datos extremos no puede frenar el cierre semanal ni los avisos de los demás.
--  * Topes a los números que entran en las cuentas del motor.
--  * El consentimiento de analítica solo lo cambia cada persona (set_my_analytics), no un administrador.

-- Por si ya hubiera valores fuera de rango, se recortan antes de poner los topes.
update public.tasks set points_per_time = least(points_per_time, 1000) where points_per_time > 1000;
update public.tasks set weekly_quantity = 100 where weekly_quantity > 100;
update public.tasks set max_per_week = 100 where max_per_week > 100;
update public.rewards set cost = 100000 where cost > 100000;
update public.households set review_deadline_offset = interval '7 days'
  where review_deadline_offset > interval '7 days';
update public.households set review_deadline_offset = interval '0'
  where review_deadline_offset < interval '0';

alter table public.tasks
  add constraint tasks_points_max check (points_per_time <= 1000),
  add constraint tasks_quantity_max check (weekly_quantity <= 100),
  add constraint tasks_max_per_week_max check (max_per_week <= 100);
alter table public.task_participants
  add constraint task_participants_quota_max check (quota_override <= 100);
alter table public.rewards add constraint rewards_cost_max check (cost <= 100000);
alter table public.households add constraint households_review_offset_range
  check (review_deadline_offset >= interval '0' and review_deadline_offset <= interval '7 days');
alter table public.streak_bonus_tiers add constraint streak_tiers_weeks_max check (weeks <= 520);

revoke update (analytics_enabled) on public.members from authenticated;

create or replace function public.close_due_weeks(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h public.households;
  v_w public.weeks;
  v_r public.week_reviews;
  v_local timestamp;
  v_review_start timestamp;
  v_start date;
begin
  for v_h in select * from public.households h order by h.created_at, h.id loop
    -- Cada hogar va en su propio bloque: si uno falla, se revierte solo lo suyo y siguen los demás.
    begin
    v_local := p_now at time zone v_h.timezone;

    -- 1) abierta -> en revisión
    for v_w in select * from public.weeks w where w.household_id = v_h.id and w.status = 'open' order by w.start_date loop
      v_review_start := (v_w.start_date + ((v_h.review_dow - v_h.week_start_dow + 7) % 7))::timestamp;
      if v_local >= v_review_start then
        update public.weeks set status = 'in_review' where id = v_w.id;
        insert into public.week_reviews (week_id, member_id)
          select v_w.id, a.member_id from public.week_assignments a
          where a.week_id = v_w.id and a.quota > 0 group by a.member_id
        on conflict (week_id, member_id) do nothing;
        -- Se cierra sola cuando no queda nada pendiente (nada que revisar, o todos revisados antes).
        if not exists (select 1 from public.week_reviews r where r.week_id = v_w.id and r.status = 'pending') then
          update public.weeks set status = 'closed', closed_at = now(),
            closed_reason = case when exists (
              select 1 from public.week_reviews r where r.week_id = v_w.id and r.status = 'confirmed'
            ) then 'review'::public.week_close_reason else 'auto'::public.week_close_reason end
          where id = v_w.id;
        end if;
      end if;
    end loop;

    -- 2) revisiones vencidas -> Todo OK
    for v_w in select * from public.weeks w where w.household_id = v_h.id and w.status = 'in_review' order by w.start_date loop
      v_review_start := (v_w.start_date + ((v_h.review_dow - v_h.week_start_dow + 7) % 7))::timestamp;
      if v_local >= v_review_start + v_h.review_deadline_offset then
        for v_r in select * from public.week_reviews r where r.week_id = v_w.id and r.status = 'pending' order by r.id loop
          perform public.finalize_review(v_r.id, null, null, 'auto_closed');
        end loop;
      end if;
    end loop;

    -- 3) semana actual
    v_start := v_local::date - ((extract(isodow from v_local)::integer - v_h.week_start_dow + 7) % 7);
    perform public._generate_week(v_h.id, v_start);
    exception when others then
      raise warning 'close_due_weeks: hogar % (%): %', v_h.id, sqlstate, sqlerrm;
    end;
  end loop;
end;
$$;

create or replace function public.queue_midweek_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week record;
  v_local timestamp;
  v_before integer;
  v_after integer;
begin
  select count(*) into v_before from public.notifications_outbox;
  for v_week in
    select w.id, w.start_date, w.end_date, h.timezone
    from public.weeks w join public.households h on h.id = w.household_id
    where w.status = 'open'
  loop
    begin
    v_local := p_now at time zone v_week.timezone;
    -- Desde el jueves (día 4 de la semana) a las 18:00 hasta que termina la semana.
    if v_local >= (v_week.start_date + 3)::timestamp + interval '18 hours'
       and v_local < (v_week.end_date + 1)::timestamp then
      perform public._notify(
        (select coalesce(array_agg(distinct m.user_id), '{}')
           from public.week_assignments a join public.members m on m.id = a.member_id
           where a.week_id = v_week.id and a.quota > 0 and a.self_done_count < a.quota
             and m.user_id is not null and m.removed_at is null
             and not public._member_week_settled(v_week.id, m.id)
             and not exists (select 1 from public.member_week_modes mw where mw.member_id = m.id and mw.week_id = v_week.id and mw.mode = 'away')),
        'midweek_reminder', 'Te quedan tareas esta semana', 'Mirá lo que falta en CasitApp.',
        jsonb_build_object('route', '/home'), 'midweek:' || v_week.id);
    end if;
    exception when others then
      raise warning 'queue_midweek_reminders: semana % (%): %', v_week.id, sqlstate, sqlerrm;
    end;
  end loop;
  select count(*) into v_after from public.notifications_outbox;
  return v_after - v_before;
end;
$$;
