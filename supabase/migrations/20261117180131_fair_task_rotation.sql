-- Migración 12: reparto parejo de las tareas asignadas con rotación.
-- Antes, la rotación dependía solo del número de semana y TODAS las tareas rotativas le tocaban a la misma
-- persona. Ahora la posición de cada tarea desplaza el índice, y cada semana el reparto rota.
-- (Reemplaza _generate_week de la migración 7; el resto de la función no cambia.)

create or replace function public._generate_week(p_household_id uuid, p_start date)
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
  v_assigned_idx integer := 0;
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
      v_assigned_idx := v_assigned_idx + 1;
      if not v_task.rotation_enabled and v_task.default_member_id = any (v_members) then
        v_owner := v_task.default_member_id;
      else
        -- La posición de la tarea desplaza la rotación: así las tareas rotativas no caen todas en la misma persona.
        v_owner := v_members[1 + ((v_week_no + v_assigned_idx) % v_n)];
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
