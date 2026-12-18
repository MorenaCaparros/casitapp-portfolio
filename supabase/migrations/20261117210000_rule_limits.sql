-- Migración 15: topes para que las reglas no se puedan aprovechar (revisión con Opus, 2026-11-17).
--  * tasks.max_per_week: máximo de veces por persona y semana para una libre (null = sin tope; existentes = 3).
--  * El cierre automático no acredita libres tomadas que nadie revisó (antes: 200 tomas = 3075 puntos).
--  * household_rules.max_away_weeks_per_month: tope de ausente (null = sin tope), igual que ocupado.

alter table public.tasks add column max_per_week smallint check (max_per_week >= 1);
alter table public.tasks add constraint tasks_max_only_free check (kind = 'free' or max_per_week is null);
update public.tasks set max_per_week = 3 where kind = 'free';
grant insert (max_per_week), update (max_per_week) on public.tasks to authenticated;

alter table public.household_rules add column max_away_weeks_per_month smallint check (max_away_weeks_per_month >= 0);
grant update (max_away_weeks_per_month) on public.household_rules to authenticated;

create or replace function public.take_free_task(
  p_task_id uuid,
  p_times integer default 1,
  p_member_id uuid default null,
  p_client_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks;
  v_member public.members;
  v_week public.weeks;
  v_tz text;
  v_today date;
  v_id uuid;
  v_taken integer;
begin
  if p_client_id is not null then
    -- Serializa los reintentos del mismo id y devuelve el resultado de la primera vez.
    perform pg_advisory_xact_lock(hashtextextended(p_client_id::text, 0));
    select a.result_id into v_id from public.processed_client_actions a
      where a.client_id = p_client_id and a.user_id = (select auth.uid());
    if found then
      return v_id;
    end if;
  end if;

  select * into v_task from public.tasks where id = p_task_id;
  if not found or not public.is_member_of(v_task.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_task.kind <> 'free' or not v_task.active then
    raise exception 'Solo se pueden tomar tareas libres activas' using errcode = '22023';
  end if;
  if p_times is null or p_times < 1 or p_times > 50 then
    raise exception 'La cantidad tiene que estar entre 1 y 50' using errcode = '22023';
  end if;

  select * into v_member from public.members m
    where m.id = coalesce(p_member_id, public.current_member_in(v_task.household_id))
      and m.household_id = v_task.household_id and m.removed_at is null;
  if not found or not public.can_act_as(v_member.id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select h.timezone into v_tz from public.households h where h.id = v_task.household_id;
  v_today := (now() at time zone v_tz)::date;
  select * into v_week from public.weeks w
    where w.household_id = v_task.household_id and w.status = 'open' and w.start_date <= v_today
    order by w.start_date desc limit 1;
  if not found then
    raise exception 'No hay una semana abierta' using errcode = '55000';
  end if;

  -- Tope semanal por persona: sin él se podía tomar una libre cientos de veces y cobrarla.
  if v_task.max_per_week is not null then
    select coalesce(sum(a.quota), 0) into v_taken from public.week_assignments a
      where a.week_id = v_week.id and a.task_id = v_task.id and a.member_id = v_member.id;
    if v_taken + p_times > v_task.max_per_week then
      raise exception 'Esta tarea libre se puede tomar como máximo % veces por semana (ya van %)',
        v_task.max_per_week, v_taken using errcode = '23514';
    end if;
  end if;

  insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, priority_snapshot)
    values (v_week.id, v_task.id, v_member.id, 'free_taken', p_times, v_task.points_per_time, v_task.is_priority)
  on conflict (week_id, task_id, member_id) do update
    set quota = public.week_assignments.quota + p_times,
        completed_times = public.week_assignments.completed_times + p_times
  returning id into v_id;
  if p_client_id is not null then
    insert into public.processed_client_actions (client_id, user_id, result_id)
      values (p_client_id, (select auth.uid()), v_id);
  end if;
  return v_id;
end;
$$;

create or replace function public.finalize_review(
  p_review_id uuid,
  p_reviewer_id uuid,
  p_exceptions jsonb,
  p_status public.review_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.week_reviews;
  v_week public.weeks;
  v_rules public.household_rules;
  v_exc jsonb;
  v_lines jsonb;
  v_tiers jsonb;
  v_mode public.availability_mode;
  v_streak public.member_streaks;
  v_calc jsonb;
  v_line jsonb;
  v_bonus integer;
begin
  select * into v_review from public.week_reviews where id = p_review_id for update;
  if not found then
    raise exception 'Revisión inexistente' using errcode = '22023';
  end if;
  if v_review.status <> 'pending' then
    return;
  end if;

  select * into v_week from public.weeks where id = v_review.week_id for update;
  if v_week.status <> 'in_review' then
    raise exception 'La semana no está en revisión' using errcode = '55000';
  end if;

  -- Excepciones del validador (por defecto la semana es "Todo OK").
  for v_exc in select value from jsonb_array_elements(coalesce(p_exceptions, '[]'::jsonb)) loop
    update public.week_assignments a set
      completed_times = coalesce((v_exc ->> 'completed')::smallint, a.completed_times),
      half_done_times = coalesce((v_exc ->> 'half')::smallint, a.half_done_times),
      review_comment = coalesce(v_exc ->> 'comment', a.review_comment)
    where a.id = (v_exc ->> 'assignment_id')::uuid
      and a.week_id = v_review.week_id
      and a.member_id = v_review.member_id;
    if not found then
      raise exception 'La asignación % no pertenece a esta revisión', v_exc ->> 'assignment_id' using errcode = '22023';
    end if;
  end loop;

  select * into v_rules from public.household_rules where household_id = v_week.household_id;
  select coalesce(jsonb_agg(jsonb_build_object('weeks', t.weeks, 'bonus_pct', t.bonus_pct)), '[]'::jsonb)
    into v_tiers from public.streak_bonus_tiers t where t.household_id = v_week.household_id;
  select m.mode into v_mode from public.member_week_modes m
    where m.member_id = v_review.member_id and m.week_id = v_review.week_id;
  select * into v_streak from public.member_streaks where member_id = v_review.member_id for update;
  -- Sin revisión, las libres tomadas no se acreditan (ni restan): nadie confirmó que se hicieron.
  if p_status = 'auto_closed' then
    update public.week_assignments set completed_times = 0, half_done_times = 0
      where week_id = v_review.week_id and member_id = v_review.member_id and source = 'free_taken';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'points', a.points_snapshot, 'quota', a.quota,
      'completed', a.completed_times, 'half', a.half_done_times, 'priority', a.priority_snapshot)), '[]'::jsonb)
    into v_lines from public.week_assignments a
    where a.week_id = v_review.week_id and a.member_id = v_review.member_id
      and (p_status <> 'auto_closed' or a.source <> 'free_taken');

  v_calc := public.compute_member_week(
    v_lines, v_rules.half_done_pct, v_rules.penalty_enabled, v_rules.incomplete_pct,
    v_rules.priority_incomplete_pct, v_mode, v_streak.current_weeks, v_tiers);

  -- Sumas primero, restas después, bonus al final (ADR 003).
  for v_line in select value from jsonb_array_elements(v_calc -> 'lines') loop
    if (v_line ->> 'gain')::integer > 0 then
      perform public.apply_ledger_entry(v_week.household_id, v_review.member_id, v_week.id, 'task',
        (v_line ->> 'gain')::integer, (v_line ->> 'id')::uuid,
        'review:' || p_review_id || ':task:' || (v_line ->> 'id'));
    end if;
  end loop;
  for v_line in select value from jsonb_array_elements(v_calc -> 'lines') loop
    if (v_line ->> 'penalty')::integer > 0 then
      perform public.apply_ledger_entry(v_week.household_id, v_review.member_id, v_week.id, 'penalty',
        -(v_line ->> 'penalty')::integer, (v_line ->> 'id')::uuid,
        'review:' || p_review_id || ':penalty:' || (v_line ->> 'id'));
    end if;
  end loop;
  v_bonus := (v_calc ->> 'bonus')::integer;
  if v_bonus > 0 then
    perform public.apply_ledger_entry(v_week.household_id, v_review.member_id, v_week.id, 'streak_bonus',
      v_bonus, p_review_id, 'review:' || p_review_id || ':bonus');
  end if;

  if not (v_calc ->> 'paused')::boolean then
    update public.member_streaks set
      current_weeks = (v_calc ->> 'streak_after')::smallint,
      best_weeks = greatest(best_weeks, (v_calc ->> 'streak_after')::smallint),
      last_counted_week_id = v_week.id
    where member_id = v_review.member_id;
  end if;

  update public.week_reviews
    set status = p_status, reviewed_by = p_reviewer_id, confirmed_at = now()
    where id = p_review_id;

  -- Cuando no quedan revisiones pendientes, la semana se cierra.
  if not exists (select 1 from public.week_reviews r where r.week_id = v_week.id and r.status = 'pending') then
    update public.weeks set
      status = 'closed',
      closed_at = now(),
      closed_reason = case when exists (
        select 1 from public.week_reviews r where r.week_id = v_week.id and r.status = 'confirmed'
      ) then 'review'::public.week_close_reason else 'auto'::public.week_close_reason end
    where id = v_week.id;
  end if;
end;
$$;

create or replace function public.set_availability(p_member_id uuid, p_week_id uuid, p_mode public.availability_mode)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week public.weeks;
  v_member public.members;
  v_rules public.household_rules;
  v_count integer;
  v_limit smallint;
begin
  select * into v_week from public.weeks where id = p_week_id;
  select * into v_member from public.members where id = p_member_id;
  if v_week.id is null or v_member.id is null or v_week.household_id <> v_member.household_id
     or not public.is_member_of(v_week.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  -- Uno mismo (o un adulto por un niño) puede fijar su modo; el admin puede desactivar el de otro.
  if not (public.can_act_as(p_member_id) or (p_mode is null and public.is_admin_of(v_week.household_id))) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_week.status <> 'open' then
    raise exception 'La semana no está abierta' using errcode = '55000';
  end if;

  if p_mode is null then
    delete from public.member_week_modes where member_id = p_member_id and week_id = p_week_id;
    return;
  end if;

  if p_mode in ('busy', 'away') then
    select * into v_rules from public.household_rules where household_id = v_week.household_id;
    v_limit := case when p_mode = 'busy' then v_rules.max_busy_weeks_per_month else v_rules.max_away_weeks_per_month end;
    if v_limit is not null then
      select count(*) into v_count from public.member_week_modes mw join public.weeks w on w.id = mw.week_id
        where mw.member_id = p_member_id and mw.mode = p_mode and mw.week_id <> p_week_id
          and date_trunc('month', w.start_date) = date_trunc('month', v_week.start_date);
      if v_count + 1 > v_limit then
        raise exception 'Se alcanzó el máximo de semanas en modo % este mes',
          case when p_mode = 'busy' then 'ocupado' else 'ausente' end using errcode = '23514';
      end if;
    end if;
  end if;

  insert into public.member_week_modes (member_id, week_id, mode, set_by)
    values (p_member_id, p_week_id, p_mode, public.current_member_in(v_week.household_id))
  on conflict (member_id, week_id) do update
    set mode = excluded.mode, set_by = excluded.set_by, created_at = now();

  if p_mode = 'away' then
    perform public._redistribute_member(p_week_id, p_member_id);
  end if;
end;
$$;
