-- Migración 22: revisión anticipada ("Revisar ahora"): un validador puede aprobar a una persona en cualquier
-- momento de la semana; esa persona queda cerrada y el resto sigue el ciclo normal.
-- Los arreglos vienen de una revisión de diseño (ver HANDOFF):
--  * la semana solo se cierra si está en revisión y no quedan pendientes (revisar a uno no cierra la de los demás);
--  * close_due_weeks cierra cuando "no hay pendientes" (si todos se revisaron antes, no queda trabada);
--  * nunca se reabre una revisión confirmada (duplicaría la racha);
--  * la persona ya revisada no puede tomar libres, cambiar de modo, intercambiar ni recibir tareas repartidas;
--  * orden de bloqueos: primero la semana, después la revisión.

create function public._member_week_settled(p_week_id uuid, p_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.week_reviews r
    where r.week_id = p_week_id and r.member_id = p_member_id and r.status <> 'pending'
  );
$$;

revoke execute on function public._member_week_settled(uuid, uuid) from public, anon;
-- Lo usa una policy: necesita permiso de `authenticated` (solo dice si una revisión ya está resuelta).
grant execute on function public._member_week_settled(uuid, uuid) to authenticated;

drop function public.finalize_review(uuid, uuid, jsonb, public.review_status);

create or replace function public.finalize_review(
  p_review_id uuid,
  p_reviewer_id uuid,
  p_exceptions jsonb,
  p_status public.review_status,
  p_early boolean default false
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
  v_week_id uuid;
begin
  -- Orden de bloqueos: primero la semana y después la revisión (así no se traban entre sí
  -- una revisión anticipada y el cierre automático).
  select r.week_id into v_week_id from public.week_reviews r where r.id = p_review_id;
  if not found then
    raise exception 'Revisión inexistente' using errcode = '22023';
  end if;
  select * into v_week from public.weeks where id = v_week_id for update;
  select * into v_review from public.week_reviews where id = p_review_id for update;
  if v_review.status <> 'pending' then
    return;
  end if;
  -- Normal: la semana está en revisión. Anticipada: solo con la semana abierta y confirmada por un validador.
  if not (v_week.status = 'in_review' or (p_early and v_week.status = 'open' and p_status = 'confirmed')) then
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
  -- Solo se cierra una semana que ya está en revisión: revisar a una persona antes no cierra la de las demás.
  if v_week.status = 'in_review'
     and not exists (select 1 from public.week_reviews r where r.week_id = v_week.id and r.status = 'pending') then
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

create function public.review_member_now(
  p_member_id uuid,
  p_week_id uuid,
  p_exceptions jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.members;
  v_week public.weeks;
  v_review public.week_reviews;
  v_today date;
  v_reviewer uuid;
begin
  select * into v_member from public.members where id = p_member_id;
  select * into v_week from public.weeks where id = p_week_id;
  if v_member.id is null or v_week.id is null or v_week.household_id <> v_member.household_id
     or not public.is_validator_of(p_member_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_member.removed_at is not null then
    raise exception 'Esa persona ya no está en el hogar' using errcode = '22023';
  end if;

  -- Primero la semana (mismo orden de bloqueos que finalize_review) y recién después se miran los estados.
  select * into v_week from public.weeks where id = p_week_id for update;
  if v_week.status not in ('open', 'in_review') then
    raise exception 'La semana ya está cerrada' using errcode = '55000';
  end if;
  select (now() at time zone h.timezone)::date into v_today from public.households h where h.id = v_week.household_id;
  if v_week.start_date > v_today then
    raise exception 'La semana todavía no empezó' using errcode = '55000';
  end if;
  -- Si quedó una semana anterior sin revisar, va primero: si no, la racha se calcularía en desorden.
  if exists (
    select 1 from public.week_reviews r join public.weeks w on w.id = r.week_id
    where r.member_id = p_member_id and r.status = 'pending' and w.start_date < v_week.start_date
  ) then
    raise exception 'Primero hay que revisar la semana anterior de esa persona' using errcode = '55000';
  end if;
  if not exists (
    select 1 from public.week_assignments a where a.week_id = p_week_id and a.member_id = p_member_id and a.quota > 0
  ) then
    raise exception 'Esa persona no tiene tareas esta semana' using errcode = '22023';
  end if;

  -- Nunca se reabre una revisión ya hecha (duplicaría la racha): se crea si falta y se exige que esté pendiente.
  insert into public.week_reviews (week_id, member_id) values (p_week_id, p_member_id)
    on conflict (week_id, member_id) do nothing;
  select * into v_review from public.week_reviews where week_id = p_week_id and member_id = p_member_id;
  if v_review.status <> 'pending' then
    raise exception 'La revisión ya fue confirmada' using errcode = '55000';
  end if;

  v_reviewer := public.current_member_in(v_week.household_id);
  if v_week.status = 'open' then
    -- Esa persona queda cerrada: los intercambios pendientes de sus tareas ya no corresponden.
    update public.task_swaps s set status = 'cancelled'
      where s.week_id = p_week_id and s.status = 'pending'
        and (s.from_assignment_id in (select a.id from public.week_assignments a where a.week_id = p_week_id and a.member_id = p_member_id)
          or s.to_assignment_id in (select a.id from public.week_assignments a where a.week_id = p_week_id and a.member_id = p_member_id));
  end if;
  perform public.finalize_review(v_review.id, v_reviewer, p_exceptions, 'confirmed', v_week.status = 'open');
end;
$$;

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
    order by w.start_date desc limit 1
    for share of w;
  if not found then
    raise exception 'No hay una semana abierta' using errcode = '55000';
  end if;
  if public._member_week_settled(v_week.id, v_member.id) then
    raise exception 'La semana de esa persona ya fue revisada' using errcode = '55000';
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
  if public._member_week_settled(p_week_id, p_member_id) then
    raise exception 'La semana de esa persona ya fue revisada' using errcode = '55000';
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

create or replace function public.propose_swap(p_from_assignment_id uuid, p_to_assignment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from public.week_assignments;
  v_to public.week_assignments;
  v_week public.weeks;
  v_id uuid;
begin
  select * into v_from from public.week_assignments where id = p_from_assignment_id;
  select * into v_to from public.week_assignments where id = p_to_assignment_id;
  if v_from.id is null or v_to.id is null or v_from.week_id <> v_to.week_id then
    raise exception 'Las dos tareas tienen que ser de la misma semana' using errcode = '22023';
  end if;
  select * into v_week from public.weeks where id = v_from.week_id;
  if not public.is_member_of(v_week.household_id) or not public.can_act_as(v_from.member_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_week.status <> 'open' then
    raise exception 'La semana no está abierta' using errcode = '55000';
  end if;
  if public._member_week_settled(v_week.id, v_from.member_id) or public._member_week_settled(v_week.id, v_to.member_id) then
    raise exception 'La semana de esa persona ya fue revisada' using errcode = '55000';
  end if;
  if v_from.member_id = v_to.member_id then
    raise exception 'No se puede intercambiar con uno mismo' using errcode = '22023';
  end if;
  if v_from.source = 'free_taken' or v_to.source = 'free_taken' then
    raise exception 'Las tareas libres tomadas no se intercambian' using errcode = '22023';
  end if;
  if exists (select 1 from public.week_assignments x where x.week_id = v_from.week_id and x.task_id = v_from.task_id and x.member_id = v_to.member_id)
     or exists (select 1 from public.week_assignments x where x.week_id = v_from.week_id and x.task_id = v_to.task_id and x.member_id = v_from.member_id) then
    raise exception 'Alguno ya tiene la otra tarea en esta semana' using errcode = '23505';
  end if;

  insert into public.task_swaps (week_id, from_assignment_id, to_assignment_id, proposed_by)
    values (v_from.week_id, v_from.id, v_to.id, public.current_member_in(v_week.household_id))
    returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.respond_swap(p_swap_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_swap public.task_swaps;
  v_from public.week_assignments;
  v_to public.week_assignments;
  v_week public.weeks;
  v_me uuid;
begin
  select * into v_swap from public.task_swaps where id = p_swap_id for update;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_from from public.week_assignments where id = v_swap.from_assignment_id for update;
  select * into v_to from public.week_assignments where id = v_swap.to_assignment_id for update;
  select * into v_week from public.weeks where id = v_swap.week_id;
  v_me := public.current_member_in(v_week.household_id);
  -- Responde el destinatario (o un adulto por un niño). Quien propuso solo puede retirar su propuesta:
  -- si no, un adulto podría pasarle una tarea a un niño y aceptarla él mismo "en nombre del niño".
  if not (public.can_act_as(v_to.member_id) or (v_me is not null and v_me = v_swap.proposed_by)) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_accept and v_me = v_swap.proposed_by then
    raise exception 'No podés aceptar un intercambio que propusiste vos' using errcode = '42501';
  end if;
  if v_swap.status <> 'pending' or v_week.status <> 'open' then
    raise exception 'El intercambio ya no está pendiente' using errcode = '55000';
  end if;
  if p_accept and (public._member_week_settled(v_week.id, v_from.member_id) or public._member_week_settled(v_week.id, v_to.member_id)) then
    raise exception 'La semana de esa persona ya fue revisada' using errcode = '55000';
  end if;

  if p_accept then
    -- Se cruzan los dueños (en dos pasos por el índice único (semana, tarea, miembro)).
    update public.week_assignments set member_id = v_from.member_id where id = v_to.id;
    update public.week_assignments set member_id = v_to.member_id where id = v_from.id;
    update public.task_swaps set status = 'cancelled'
      where status = 'pending' and id <> v_swap.id
        and (from_assignment_id in (v_from.id, v_to.id) or to_assignment_id in (v_from.id, v_to.id));
  end if;
  update public.task_swaps set
    status = case
      when p_accept then 'accepted'::public.swap_status
      when v_me = v_swap.proposed_by then 'cancelled'::public.swap_status
      else 'rejected'::public.swap_status
    end,
    responded_by = public.current_member_in(v_week.household_id)
  where id = v_swap.id;
end;
$$;

create or replace function public._redistribute_member(p_week_id uuid, p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week public.weeks;
  v_a public.week_assignments;
  v_cand uuid;
  v_unit integer;
begin
  select * into v_week from public.weeks where id = p_week_id;

  for v_a in
    select * from public.week_assignments a
    where a.week_id = p_week_id and a.member_id = p_member_id
      and a.source in ('assigned', 'shared_quota') and a.quota > 0
    order by a.id
  loop
    for v_unit in 1 .. v_a.quota loop
      select m.id into v_cand
        from public.members m
        where m.household_id = v_week.household_id and m.removed_at is null and m.id <> p_member_id
          and (not exists (select 1 from public.task_participants tp where tp.task_id = v_a.task_id)
               or exists (select 1 from public.task_participants tp where tp.task_id = v_a.task_id and tp.member_id = m.id))
          and not exists (select 1 from public.member_week_modes mw
                          where mw.member_id = m.id and mw.week_id = p_week_id and mw.mode = 'away')
          -- La semana de una persona ya revisada no se toca: nadie le pagaría las tareas nuevas.
          and not public._member_week_settled(p_week_id, m.id)
        order by (select coalesce(sum(x.quota * x.points_snapshot), 0) from public.week_assignments x
                  where x.week_id = p_week_id and x.member_id = m.id), m.id
        limit 1;
      exit when v_cand is null;

      insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, priority_snapshot)
        values (p_week_id, v_a.task_id, v_cand, v_a.source, 1, v_a.points_snapshot, v_a.priority_snapshot)
      on conflict (week_id, task_id, member_id) do update
        set quota = public.week_assignments.quota + 1,
            completed_times = public.week_assignments.completed_times + 1;
      -- Se descuenta de la fila original solo si hubo a quién dársela.
      update public.week_assignments set quota = quota - 1, completed_times = greatest(completed_times - 1, 0) where id = v_a.id;
    end loop;
  end loop;

  delete from public.week_assignments where week_id = p_week_id and member_id = p_member_id
    and source in ('assigned', 'shared_quota') and quota = 0;
end;
$$;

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
  end loop;
end;
$$;

create or replace function public.week_reviews_notify_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Una revisión anticipada no avisa "hay una semana para revisar" (quien revisa ya está mirando).
  if (select w.status from public.weeks w where w.id = new.week_id) <> 'in_review' then
    return new;
  end if;
  perform public._notify(
    (select coalesce(array_agg(v.user_id), '{}') from public.member_validators mv
       join public.members v on v.id = mv.validator_member_id
       where mv.member_id = new.member_id and v.user_id is not null and v.removed_at is null),
    'review_pending', 'Hay una semana para revisar', 'Entrá a CasitApp y confirmá con Todo OK.',
    jsonb_build_object('route', '/home'), 'review:' || new.id);
  return new;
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
  end loop;
  select count(*) into v_after from public.notifications_outbox;
  return v_after - v_before;
end;
$$;

drop policy week_assignments_update_self on public.week_assignments;
create policy week_assignments_update_self on public.week_assignments for update to authenticated
  using (
    public.can_act_as(member_id)
    and exists (select 1 from public.weeks w where w.id = week_id and w.status = 'open')
    and not public._member_week_settled(week_id, member_id)
  )
  with check (public.can_act_as(member_id) and not public._member_week_settled(week_id, member_id));

revoke execute on function public.finalize_review(uuid, uuid, jsonb, public.review_status, boolean) from public, anon, authenticated;
revoke execute on function public.review_member_now(uuid, uuid, jsonb) from public, anon;
grant execute on function public.review_member_now(uuid, uuid, jsonb) to authenticated;
