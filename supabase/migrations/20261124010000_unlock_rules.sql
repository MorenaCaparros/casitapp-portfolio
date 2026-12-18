-- Migración 24: recompensas que se desbloquean con las tareas, tareas diarias y opcionales, y límites por período.
--  * tasks.cadence ('daily' | 'weekly') y tasks.is_optional (solo asignadas y compartidas).
--  * week_assignments guarda una copia (optional_snapshot, cadence_snapshot) igual que los puntos, así editar
--    la tarea no cambia una semana ya armada; un trigger las completa en CUALQUIER insert.
--  * rewards: unlock_requires ('none' | 'daily' | 'weekly'), unlock_scope ('me' | 'all'), limit_period ('day' | 'week' | 'month').
--  * household_rules.unlock_mode: 'marked' (lo que cada uno marcó) | 'reviewed' (solo lo ya revisado) | 'off'.
--  * Motor: una opcional no hecha no resta ni corta la racha; "Todo OK" no paga opcionales que nadie marcó.

alter table public.tasks
  add column cadence text not null default 'weekly' check (cadence in ('daily', 'weekly')),
  add column is_optional boolean not null default false,
  add constraint tasks_optional_not_free check (not (is_optional and kind = 'free'));
alter table public.week_assignments
  add column optional_snapshot boolean not null default false,
  add column cadence_snapshot text not null default 'weekly' check (cadence_snapshot in ('daily', 'weekly'));
alter table public.rewards
  add column unlock_requires text not null default 'none' check (unlock_requires in ('none', 'daily', 'weekly')),
  add column unlock_scope text not null default 'me' check (unlock_scope in ('me', 'all')),
  add column limit_period text check (limit_period in ('day', 'week', 'month'));
alter table public.household_rules
  add column unlock_mode text not null default 'marked' check (unlock_mode in ('marked', 'reviewed', 'off'));

grant insert (cadence, is_optional), update (cadence, is_optional) on public.tasks to authenticated;
grant insert (unlock_requires, unlock_scope, limit_period), update (unlock_requires, unlock_scope, limit_period)
  on public.rewards to authenticated;
grant update (unlock_mode) on public.household_rules to authenticated;

create function public.week_assignments_snapshot_flags()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select (t.is_optional and t.kind <> 'free'), t.cadence into new.optional_snapshot, new.cadence_snapshot
    from public.tasks t where t.id = new.task_id;
  return new;
end;
$$;
revoke execute on function public.week_assignments_snapshot_flags() from public, anon, authenticated;
create trigger week_assignments_snapshot_flags
  before insert on public.week_assignments
  for each row execute function public.week_assignments_snapshot_flags();

-- Las semanas que ya existen conservan lo que valían: las tareas existentes no son opcionales ni diarias todavía.

-- ---------------------------------------------------------------------------
-- Motor de puntos
-- ---------------------------------------------------------------------------
create or replace function public.compute_member_week(
  p_lines jsonb,
  p_half_pct integer,
  p_penalty_enabled boolean,
  p_incomplete_pct integer,
  p_priority_pct integer,
  p_mode public.availability_mode,
  p_streak_before integer,
  p_tiers jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_line jsonb;
  v_out jsonb := '[]'::jsonb;
  v_q integer;
  v_c integer;
  v_h integer;
  v_i integer;
  v_pts integer;
  v_prio boolean;
  v_opt boolean;
  v_gain integer;
  v_pen integer;
  v_gain_total integer := 0;
  v_pen_total integer := 0;
  v_count integer := 0;
  v_all_complete boolean := true;
  v_paused boolean;
  v_streak integer := coalesce(p_streak_before, 0);
  v_bonus_pct integer := 0;
  v_bonus integer := 0;
  v_perfect boolean;
begin
  for v_line in select value from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_q := (v_line ->> 'quota')::integer;
    continue when v_q is null or v_q <= 0;
    v_c := coalesce((v_line ->> 'completed')::integer, v_q);
    v_h := coalesce((v_line ->> 'half')::integer, 0);
    v_pts := coalesce((v_line ->> 'points')::integer, 0);
    v_prio := coalesce((v_line ->> 'priority')::boolean, false);
    v_opt := coalesce((v_line ->> 'optional')::boolean, false);
    if v_c < 0 or v_h < 0 or v_c + v_h > v_q then
      raise exception 'Contadores inválidos en la línea %', v_line ->> 'id' using errcode = '22023';
    end if;
    v_i := v_q - v_c - v_h;

    v_gain := round(v_c * v_pts + v_h * v_pts * p_half_pct / 100.0)::integer;
    v_pen := 0;
    -- Una opcional que no se hizo no resta ni corta la racha.
    if p_penalty_enabled and p_mode is null and not v_opt then
      v_pen := round(v_i * v_pts * (case when v_prio then p_priority_pct else p_incomplete_pct end) / 100.0)::integer;
    end if;

    -- Quien solo tiene opcionales no acumula racha (no hay nada comprometido).
    if not v_opt then
      v_count := v_count + 1;
      v_all_complete := v_all_complete and v_i = 0 and v_h = 0;
    end if;
    v_gain_total := v_gain_total + v_gain;
    v_pen_total := v_pen_total + v_pen;
    v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_line -> 'id', 'gain', v_gain, 'penalty', v_pen));
  end loop;

  v_paused := p_mode is not null or v_count = 0;
  v_perfect := not v_paused and v_all_complete;

  if not v_paused then
    if v_perfect then
      v_streak := v_streak + 1;
      -- Tramo más alto alcanzado; el último tramo es el tope.
      select t.bonus_pct into v_bonus_pct
        from jsonb_to_recordset(coalesce(p_tiers, '[]'::jsonb)) as t(weeks integer, bonus_pct integer)
        where t.weeks <= v_streak
        order by t.weeks desc
        limit 1;
      v_bonus_pct := coalesce(v_bonus_pct, 0);
      v_bonus := round(v_gain_total * v_bonus_pct / 100.0)::integer;
    else
      v_streak := 0;
    end if;
  end if;

  return jsonb_build_object(
    'lines', v_out,
    'gain_total', v_gain_total,
    'penalty_total', v_pen_total,
    'perfect', v_perfect,
    'paused', v_paused,
    'streak_after', v_streak,
    'bonus_pct', v_bonus_pct,
    'bonus', v_bonus
  );
end;
$$;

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

  -- Las opcionales cuentan solo lo que la persona marcó: "Todo OK" no paga lo que nadie hizo.
  update public.week_assignments a set
    completed_times = least(a.self_done_count, a.quota)::smallint, half_done_times = 0
    where a.week_id = v_review.week_id and a.member_id = v_review.member_id and a.optional_snapshot;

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
      'completed', a.completed_times, 'half', a.half_done_times, 'priority', a.priority_snapshot, 'optional', a.optional_snapshot)), '[]'::jsonb)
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

revoke execute on function public.finalize_review(uuid, uuid, jsonb, public.review_status, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Desbloqueo y límites
-- ---------------------------------------------------------------------------

-- Cuántas tareas obligatorias le faltan hoy a una persona (0 = al día).
--  daily : solo las diarias; a hoy debería llevar floor(cuota × día de la semana / 7).
--  weekly: todas las obligatorias completas.
-- Opcionales, libres y quien está ocupado/ausente no tienen obligaciones. En modo 'reviewed' solo cuenta
-- que la semana de esa persona ya esté revisada.
create function public._obligation_gap(p_member_id uuid, p_period text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_m public.members;
  v_mode text;
  v_tz text;
  v_today date;
  v_week public.weeks;
  v_days integer;
begin
  select * into v_m from public.members where id = p_member_id;
  if not found then
    return 0;
  end if;
  select r.unlock_mode into v_mode from public.household_rules r where r.household_id = v_m.household_id;
  if coalesce(v_mode, 'marked') = 'off' then
    return 0;
  end if;
  select h.timezone into v_tz from public.households h where h.id = v_m.household_id;
  v_today := (now() at time zone v_tz)::date;
  select * into v_week from public.weeks w
    where w.household_id = v_m.household_id and w.status = 'open' and w.start_date <= v_today
    order by w.start_date desc limit 1;
  if not found then
    return 0;
  end if;
  if exists (select 1 from public.member_week_modes mw where mw.member_id = p_member_id and mw.week_id = v_week.id)
     or public._member_week_settled(v_week.id, p_member_id) then
    return 0;
  end if;

  if v_mode = 'reviewed' then
    return (select count(*)::integer from public.week_assignments a
      where a.week_id = v_week.id and a.member_id = p_member_id and a.quota > 0
        and not a.optional_snapshot and a.source <> 'free_taken'
        and (p_period = 'weekly' or a.cadence_snapshot = 'daily'));
  end if;

  v_days := least(7, (v_today - v_week.start_date) + 1);
  return (select count(*)::integer from public.week_assignments a
    where a.week_id = v_week.id and a.member_id = p_member_id and a.quota > 0
      and not a.optional_snapshot and a.source <> 'free_taken'
      and case when p_period = 'daily'
            then a.cadence_snapshot = 'daily' and a.self_done_count < floor(a.quota * v_days / 7.0)
            else a.self_done_count < a.quota end);
end;
$$;
revoke execute on function public._obligation_gap(uuid, text) from public, anon, authenticated;

-- Por qué una recompensa no se puede pedir ahora (reason null = se puede).
create function public._reward_lock(p_reward_id uuid, p_member_id uuid)
returns table (reason text, missing integer, who text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_r public.rewards;
  v_m public.members;
  v_mode text;
  v_tz text;
  v_today date;
  v_dow integer;
  v_since date;
  v_used integer;
  v_gap integer;
  v_names text;
  v_others integer;
begin
  select * into v_r from public.rewards where id = p_reward_id;
  select * into v_m from public.members where id = p_member_id;
  select h.timezone, h.week_start_dow into v_tz, v_dow from public.households h where h.id = v_r.household_id;
  v_today := (now() at time zone v_tz)::date;
  select r.unlock_mode into v_mode from public.household_rules r where r.household_id = v_r.household_id;

  -- 1) Límite por período (una vez por día / semana / mes). Si es de "todos", se cuenta en todo el hogar.
  if v_r.limit_period is not null then
    v_since := case v_r.limit_period
      when 'day' then v_today
      when 'week' then v_today - ((extract(isodow from v_today)::integer - v_dow + 7) % 7)
      else date_trunc('month', v_today)::date end;
    select count(*)::integer into v_used from public.vouchers v
      where v.reward_id = v_r.id and v.status in ('requested', 'approved', 'used')
        and (v.created_at at time zone v_tz)::date >= v_since
        and (v_r.unlock_scope = 'all' or v.requested_by = p_member_id);
    if v_used > 0 then
      return query select 'limit_' || v_r.limit_period, 0, null::text;
      return;
    end if;
  end if;

  -- 2) Tareas al día (las propias y, si corresponde, las de todos).
  if v_r.unlock_requires <> 'none' and coalesce(v_mode, 'marked') <> 'off' then
    v_gap := public._obligation_gap(p_member_id, v_r.unlock_requires);
    if v_gap > 0 then
      return query select case when v_mode = 'reviewed' then 'reviewed'
        when v_r.unlock_requires = 'daily' then 'tasks_today' else 'tasks_week' end, v_gap, null::text;
      return;
    end if;
    if v_r.unlock_scope = 'all' then
      select string_agg(x.display_name, ', ' order by x.display_name), sum(x.gap)::integer into v_names, v_others
        from (select m.display_name, public._obligation_gap(m.id, v_r.unlock_requires) as gap
                from public.members m
               where m.household_id = v_r.household_id and m.removed_at is null and m.id <> p_member_id) x
       where x.gap > 0;
      if v_others > 0 then
        return query select 'others', v_others, v_names;
        return;
      end if;
    end if;
  end if;
  return query select null::text, 0, null::text;
end;
$$;
revoke execute on function public._reward_lock(uuid, uuid) from public, anon, authenticated;

create function public._lock_message(p_reason text, p_who text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_reason
    when 'tasks_today' then 'Todavía faltan tareas de hoy'
    when 'tasks_week' then 'Todavía faltan tareas de la semana'
    when 'reviewed' then 'Primero hay que revisar tu semana'
    when 'others' then 'Falta que ' || coalesce(p_who, 'el resto') || ' esté al día'
    when 'limit_day' then 'Ya se usó hoy'
    when 'limit_week' then 'Ya se usó esta semana'
    when 'limit_month' then 'Ya se usó este mes'
    else 'Todavía no se puede pedir' end;
$$;
revoke execute on function public._lock_message(text, text) from public, anon, authenticated;

-- Para que la app muestre el candado y el motivo en cada recompensa.
create function public.reward_availability(p_member_id uuid)
returns table (reward_id uuid, reason text, missing integer, who text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.can_act_as(p_member_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return query
    select r.id, l.reason, l.missing, l.who
      from public.rewards r
      join public.members m on m.id = p_member_id and m.household_id = r.household_id
      cross join lateral public._reward_lock(r.id, p_member_id) l
     where r.active;
end;
$$;
revoke execute on function public.reward_availability(uuid) from public, anon;
grant execute on function public.reward_availability(uuid) to authenticated;

create or replace function public.request_voucher(
  p_reward_id uuid,
  p_member_id uuid default null,
  p_client_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reward public.rewards;
  v_member public.members;
  v_balance integer;
  v_id uuid;
  v_reason text;
  v_missing integer;
  v_who text;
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

  select * into v_reward from public.rewards where id = p_reward_id;
  if not found or not public.is_member_of(v_reward.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not v_reward.active then
    raise exception 'La recompensa no está disponible' using errcode = '22023';
  end if;

  select * into v_member from public.members m
    where m.id = coalesce(p_member_id, public.current_member_in(v_reward.household_id))
      and m.household_id = v_reward.household_id and m.removed_at is null;
  if not found or not public.can_act_as(v_member.id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  if (v_reward.audience = 'adults' and v_member.role not in ('admin', 'adult'))
     or (v_reward.audience = 'minors' and v_member.role not in ('child', 'teen')) then
    raise exception 'Esta recompensa no es para este perfil' using errcode = '22023';
  end if;

  -- Desbloqueo por tareas y límite por período (el servidor manda: el celular solo lo muestra).
  select l.reason, l.missing, l.who into v_reason, v_missing, v_who from public._reward_lock(v_reward.id, v_member.id) l;
  if v_reason is not null then
    raise exception '%', public._lock_message(v_reason, v_who) using errcode = '55000';
  end if;

  select b.balance into v_balance from public.member_balances b where b.member_id = v_member.id;
  if v_balance < v_reward.cost then
    raise exception 'Saldo insuficiente' using errcode = '23514';
  end if;

  insert into public.vouchers (household_id, reward_id, requested_by, cost_snapshot)
    values (v_reward.household_id, v_reward.id, v_member.id, v_reward.cost)
    returning id into v_id;
  if p_client_id is not null then
    insert into public.processed_client_actions (client_id, user_id, result_id)
      values (p_client_id, (select auth.uid()), v_id);
  end if;
  return v_id;
end;
$$;

revoke execute on function public.request_voucher(uuid, uuid, uuid) from public, anon;
grant execute on function public.request_voucher(uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Catálogo sugerido y hogares existentes
-- ---------------------------------------------------------------------------
update public.tasks t set cadence = 'daily'
from (values
    ('Cocinar'),
    ('Hacer la cama'),
    ('Lavar los platos'),
    ('Pasear o alimentar a la mascota'),
    ('Sacar la basura')
  ) as d (name)
where lower(t.name) = lower(d.name) and t.cadence = 'weekly' and t.kind <> 'free';

update public.rewards r set unlock_requires = d.requires, unlock_scope = d.scope, limit_period = d.period
from (values
    ('1 h de Play o compu', 'daily', 'me', 'day'),
    ('Elegir la película o la serie', 'daily', 'me', 'day'),
    ('Elegir qué se come', 'daily', 'me', 'day'),
    ('Postre o snack a elección', 'daily', 'me', 'day'),
    ('Quedarse despierto 30 min más', 'daily', 'me', 'day'),
    ('Un día sin lavar los platos', 'weekly', 'me', 'week'),
    ('1 h de ocio solo', 'weekly', 'me', 'week'),
    ('Desayuno en la cama', 'weekly', 'me', 'week'),
    ('1 h de ocio en pareja', 'weekly', 'all', 'week'),
    ('1 h de ocio en familia', 'weekly', 'all', 'week'),
    ('Salida al cine', 'weekly', 'all', 'week'),
    ('Salida a comer', 'weekly', 'all', 'month')
  ) as d (name, requires, scope, period)
where lower(r.name) = lower(d.name) and r.unlock_requires = 'none' and r.unlock_scope = 'me' and r.limit_period is null;

create or replace function public._load_default_catalog(p_household_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_template public.household_template;
  v_added integer := 0;
  v_n integer;
begin
  select h.template into v_template from public.households h where h.id = p_household_id;
  if not found then
    raise exception 'Hogar inexistente' using errcode = '22023';
  end if;

  insert into public.tasks (household_id, name, icon, effort, points_per_time, kind, weekly_quantity, rotation_enabled, max_per_week, category, cadence, is_optional)
  select p_household_id, d.name, d.icon, d.effort::public.task_effort, d.points, d.kind::public.task_kind, d.qty, d.rotation, d.max_per_week, d.category, d.cadence, d.optional
  from (values
    ('Lavar los platos', '🍽️', 'medium', 5, 'shared', 14, false, null, 'kitchen', 'daily', false),
    ('Hacer la cama', '🛏️', 'low', 2, 'assigned', 7, true, null, 'cleaning', 'daily', false),
    ('Barrer', '🧹', 'high', 8, 'assigned', 2, true, null, 'cleaning', 'weekly', false),
    ('Pasar el trapo', '🧽', 'high', 10, 'assigned', 1, true, null, 'cleaning', 'weekly', false),
    ('Limpiar el baño', '🚽', 'very_high', 15, 'assigned', 1, true, null, 'cleaning', 'weekly', false),
    ('Limpiar la cocina (mesada, hornallas)', '🍳', 'high', 10, 'assigned', 2, true, null, 'kitchen', 'weekly', false),
    ('Sacar la basura', '🗑️', 'low', 3, 'shared', 7, false, null, 'cleaning', 'daily', false),
    ('Lavar la ropa', '🧺', 'high', 8, 'assigned', 2, true, null, 'laundry', 'weekly', false),
    ('Colgar y doblar la ropa', '👕', 'medium', 6, 'assigned', 2, true, null, 'laundry', 'weekly', false),
    ('Cocinar', '🍲', 'high', 10, 'shared', 7, false, null, 'kitchen', 'daily', false),
    ('Ordenar el cuarto', '🧸', 'medium', 4, 'assigned', 3, true, null, 'kids', 'weekly', false),
    ('Pasear o alimentar a la mascota', '🐕', 'medium', 4, 'shared', 7, false, null, 'outdoor', 'daily', false),
    ('Hacer las compras', '🛒', 'high', 10, 'free', null, false, 2, 'shopping', 'weekly', false),
    ('Regar las plantas', '🪴', 'low', 3, 'free', null, false, 3, 'outdoor', 'weekly', false),
    ('Lavar el auto', '🚗', 'very_high', 15, 'free', null, false, 1, 'outdoor', 'weekly', false),
    ('Limpiar heladera o ventanas', '🪟', 'very_high', 15, 'free', null, false, 1, 'cleaning', 'weekly', false),
    ('Ordenar el placard', '🧥', 'medium', 6, 'assigned', 1, true, null, 'cleaning', 'weekly', true),
    ('Limpiar el patio o el balcón', '🪴', 'high', 8, 'assigned', 1, true, null, 'outdoor', 'weekly', true)
  ) as d (name, icon, effort, points, kind, qty, rotation, max_per_week, category, cadence, optional)
  where not exists (select 1 from public.tasks t where t.household_id = p_household_id and lower(t.name) = lower(d.name));
  get diagnostics v_n = row_count;
  v_added := v_added + v_n;

  insert into public.rewards (household_id, name, icon, cost, audience, is_shared, category, unlock_requires, unlock_scope, limit_period)
  select p_household_id, d.name, d.icon, d.cost, d.audience::public.reward_audience, d.shared, d.category, d.requires, d.scope, d.period
  from (values
    ('1 h de Play o compu', '🎮', 60, 'all', false, false, 'play', 'daily', 'me', 'day'),
    ('Elegir la película o la serie', '🎬', 40, 'all', false, false, 'play', 'daily', 'me', 'day'),
    ('Elegir qué se come', '🍕', 50, 'all', false, false, 'food', 'daily', 'me', 'day'),
    ('Postre o snack a elección', '🍨', 50, 'all', false, false, 'food', 'daily', 'me', 'day'),
    ('Un día sin lavar los platos', '🧼', 70, 'all', false, false, 'rest', 'weekly', 'me', 'week'),
    ('1 h de ocio solo', '🎧', 80, 'all', false, false, 'rest', 'weekly', 'me', 'week'),
    ('Desayuno en la cama', '🥐', 100, 'all', false, false, 'food', 'weekly', 'me', 'week'),
    ('Quedarse despierto 30 min más', '🌙', 60, 'minors', false, true, 'play', 'daily', 'me', 'day'),
    ('1 h de ocio en pareja', '💑', 120, 'adults', false, false, 'outings', 'weekly', 'all', 'week'),
    ('1 h de ocio en familia', '👨‍👩‍👧‍👦', 120, 'all', true, true, 'outings', 'weekly', 'all', 'week'),
    ('Salida al cine', '🍿', 250, 'all', false, false, 'outings', 'weekly', 'all', 'week'),
    ('Salida a comer', '🍔', 300, 'all', false, false, 'outings', 'weekly', 'all', 'month')
  ) as d (name, icon, cost, audience, shared, family_only, category, requires, scope, period)
  where (v_template <> 'couple' or not d.family_only)
    and not exists (select 1 from public.rewards r where r.household_id = p_household_id and lower(r.name) = lower(d.name));
  get diagnostics v_n = row_count;
  v_added := v_added + v_n;

  return v_added;
end;
$$;

revoke execute on function public._load_default_catalog(uuid) from public, anon, authenticated;
