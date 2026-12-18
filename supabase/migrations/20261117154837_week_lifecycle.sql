-- Migración 7: ciclo semanal (generar semana, libres, intercambios, modos, cierre automático).
--
-- Decisiones (también en BITACORA.md):
--  * generate_week es idempotente: si ya existe la semana (household, start_date) la devuelve sin tocarla.
--    Se puede generar con anticipación (p. ej. para avisar una ausencia futura).
--  * Rotación determinística: índice = nº de semana desde 2000-01-03 módulo cantidad de candidatos.
--  * Compartidas: cupos en partes iguales; el resto se reparte rotando; quota_override fija el cupo de alguien.
--  * Ausente (decisión 2 de la etapa 2): al activarlo se reparten YA sus tareas y cupos entre los demás,
--    siempre a quien tenga menos puntos comprometidos en la semana. Volver a "normal" no recupera lo ya
--    repartido: aplica desde la próxima semana.
--  * Extensiones al contrato: take_free_task acepta p_member_id (un adulto toma por un niño) y
--    close_due_weeks acepta p_now (para tests).

-- ---------------------------------------------------------------------------
-- Internas
-- ---------------------------------------------------------------------------

create function public._generate_week(p_household_id uuid, p_start date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week_id uuid;
  v_week_no integer;
  v_task public.tasks;
  v_members uuid[];
  v_n integer;
  v_owner uuid;
  v_sum_ov integer;
  v_nf integer;
  v_rest integer;
  v_k integer;
  v_i integer;
  v_m uuid;
  v_ov smallint;
  v_quota integer;
begin
  select w.id into v_week_id from public.weeks w where w.household_id = p_household_id and w.start_date = p_start;
  if found then
    return v_week_id;
  end if;

  insert into public.weeks (household_id, start_date, end_date)
    values (p_household_id, p_start, p_start + 6) returning id into v_week_id;
  v_week_no := floor((p_start - date '2000-01-03') / 7.0)::integer;

  for v_task in
    select * from public.tasks t
    where t.household_id = p_household_id and t.active and t.kind in ('assigned', 'shared')
    order by t.created_at, t.id
  loop
    -- Candidatos: participantes de la tarea (o todos los miembros activos si no hay), sin ausentes.
    select coalesce(array_agg(m.id order by m.created_at, m.id), '{}') into v_members
      from public.members m
      where m.household_id = p_household_id and m.removed_at is null
        and (not exists (select 1 from public.task_participants tp where tp.task_id = v_task.id)
             or exists (select 1 from public.task_participants tp where tp.task_id = v_task.id and tp.member_id = m.id))
        and not exists (select 1 from public.member_week_modes mw
                        where mw.member_id = m.id and mw.week_id = v_week_id and mw.mode = 'away');
    v_n := coalesce(array_length(v_members, 1), 0);
    continue when v_n = 0;

    if v_task.kind = 'assigned' then
      if not v_task.rotation_enabled and v_task.default_member_id = any (v_members) then
        v_owner := v_task.default_member_id;
      else
        v_owner := v_members[1 + (v_week_no % v_n)];
      end if;
      insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, priority_snapshot)
        values (v_week_id, v_task.id, v_owner, 'assigned', v_task.weekly_quantity, v_task.points_per_time, v_task.is_priority);
    else
      -- Compartida: overrides primero, el resto en partes iguales rotando el sobrante.
      select coalesce(sum(tp.quota_override), 0), count(*) filter (where tp.quota_override is null)
        into v_sum_ov, v_nf
        from unnest(v_members) as u (id)
        left join public.task_participants tp on tp.task_id = v_task.id and tp.member_id = u.id;
      v_rest := greatest(v_task.weekly_quantity - v_sum_ov, 0);
      v_k := 0;
      for v_i in 1 .. v_n loop
        v_m := v_members[v_i];
        select tp.quota_override into v_ov from public.task_participants tp
          where tp.task_id = v_task.id and tp.member_id = v_m;
        if v_ov is not null then
          v_quota := v_ov;
        else
          v_quota := v_rest / v_nf
            + case when ((v_k - (v_week_no % v_nf) + v_nf) % v_nf) < (v_rest % v_nf) then 1 else 0 end;
          v_k := v_k + 1;
        end if;
        if v_quota > 0 then
          insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, priority_snapshot)
            values (v_week_id, v_task.id, v_m, 'shared_quota', v_quota, v_task.points_per_time, v_task.is_priority);
        end if;
      end loop;
    end if;
  end loop;

  return v_week_id;
end;
$$;

-- Reparte las tareas y cupos de un miembro entre los demás (al pasar a "ausente").
create function public._redistribute_member(p_week_id uuid, p_member_id uuid)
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

-- ---------------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------------

create function public.generate_week(p_household_id uuid, p_start_date date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dow smallint;
begin
  if not public.is_admin_of(p_household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select h.week_start_dow into v_dow from public.households h where h.id = p_household_id;
  if extract(isodow from p_start_date)::integer <> v_dow then
    raise exception 'La semana tiene que empezar el día % de la semana', v_dow using errcode = '22023';
  end if;
  return public._generate_week(p_household_id, p_start_date);
end;
$$;

create function public.take_free_task(p_task_id uuid, p_times integer default 1, p_member_id uuid default null)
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
begin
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

  insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, priority_snapshot)
    values (v_week.id, v_task.id, v_member.id, 'free_taken', p_times, v_task.points_per_time, v_task.is_priority)
  on conflict (week_id, task_id, member_id) do update
    set quota = public.week_assignments.quota + p_times,
        completed_times = public.week_assignments.completed_times + p_times
  returning id into v_id;
  return v_id;
end;
$$;

create function public.propose_swap(p_from_assignment_id uuid, p_to_assignment_id uuid)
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

create function public.respond_swap(p_swap_id uuid, p_accept boolean)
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
begin
  select * into v_swap from public.task_swaps where id = p_swap_id for update;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_from from public.week_assignments where id = v_swap.from_assignment_id for update;
  select * into v_to from public.week_assignments where id = v_swap.to_assignment_id for update;
  select * into v_week from public.weeks where id = v_swap.week_id;
  if not public.can_act_as(v_to.member_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_swap.status <> 'pending' or v_week.status <> 'open' then
    raise exception 'El intercambio ya no está pendiente' using errcode = '55000';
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
    status = case when p_accept then 'accepted'::public.swap_status else 'rejected'::public.swap_status end,
    responded_by = public.current_member_in(v_week.household_id)
  where id = v_swap.id;
end;
$$;

-- p_mode null = volver a modo normal.
create function public.set_availability(p_member_id uuid, p_week_id uuid, p_mode public.availability_mode)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week public.weeks;
  v_member public.members;
  v_rules public.household_rules;
  v_busy_count integer;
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

  if p_mode = 'busy' then
    select * into v_rules from public.household_rules where household_id = v_week.household_id;
    if v_rules.max_busy_weeks_per_month is not null then
      select count(*) into v_busy_count
        from public.member_week_modes mw
        join public.weeks w on w.id = mw.week_id
        where mw.member_id = p_member_id and mw.mode = 'busy' and mw.week_id <> p_week_id
          and date_trunc('month', w.start_date) = date_trunc('month', v_week.start_date);
      if v_busy_count + 1 > v_rules.max_busy_weeks_per_month then
        raise exception 'Se alcanzó el máximo de semanas en modo ocupado este mes' using errcode = '23514';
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

-- ---------------------------------------------------------------------------
-- close_due_weeks: lo corre pg_cron cada hora. Idempotente.
--  1) abre la revisión cuando llega el día de revisión (hora local del hogar),
--  2) cierra como "Todo OK" las revisiones vencidas,
--  3) genera la semana actual si falta.
-- ---------------------------------------------------------------------------
create function public.close_due_weeks(p_now timestamptz default now())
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
        -- Sin nada que revisar la semana se cierra sola.
        if not exists (select 1 from public.week_reviews r where r.week_id = v_w.id) then
          update public.weeks set status = 'closed', closed_reason = 'auto', closed_at = now() where id = v_w.id;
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

revoke execute on function
  public._generate_week(uuid, date), public._redistribute_member(uuid, uuid), public.close_due_weeks(timestamptz),
  public.generate_week(uuid, date), public.take_free_task(uuid, integer, uuid),
  public.propose_swap(uuid, uuid), public.respond_swap(uuid, boolean),
  public.set_availability(uuid, uuid, public.availability_mode)
  from public, anon, authenticated;
grant execute on function
  public.generate_week(uuid, date), public.take_free_task(uuid, integer, uuid),
  public.propose_swap(uuid, uuid), public.respond_swap(uuid, boolean),
  public.set_availability(uuid, uuid, public.availability_mode)
  to authenticated;

-- Cierre automático cada hora (idempotente: schedule con el mismo nombre actualiza el job).
select cron.schedule('close_due_weeks', '0 * * * *', $cron$select public.close_due_weeks()$cron$);
