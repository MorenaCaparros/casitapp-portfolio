-- CUENTAS PARA EL REVISOR DE LAS TIENDAS. Se corre a mano en el SQL Editor de Supabase; NO es una migración.
--
-- Antes: en Supabase -> Authentication -> Users -> "Add user" -> "Create new user" (con "Auto Confirm User"),
-- crear estas dos cuentas con una contraseña elegida por vos (no se guarda en el repo):
--   revisor.admin@casitapp.test    (queda como administrador)
--   revisor.pareja@casitapp.test   (queda como adulto)
--
-- Arma un hogar de pareja con las tareas y recompensas sugeridas, 4 semanas de historial (puntos, rachas)
-- y la semana actual. Se puede correr de nuevo sin duplicar.

-- 1) Hogar y segundo adulto, pasando por las mismas funciones que usa la app.
do $$
declare
  v_admin uuid;
  v_partner uuid;
  v_hh uuid;
  v_code text;
begin
  select id into v_admin from auth.users where lower(email) = 'revisor.admin@casitapp.test';
  select id into v_partner from auth.users where lower(email) = 'revisor.pareja@casitapp.test';
  if v_admin is null or v_partner is null then
    raise exception 'Primero creá las dos cuentas en Authentication -> Users';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  select m.household_id into v_hh from public.members m where m.user_id = v_admin and m.removed_at is null;
  if v_hh is null then
    v_hh := public.create_household('Casa de demostración', 'couple', 'America/Argentina/Buenos_Aires', 'Alex', true);
  end if;

  if not exists (select 1 from public.members m where m.user_id = v_partner and m.removed_at is null) then
    insert into public.invitations (household_id, role) values (v_hh, 'adult') returning code into v_code;
    perform set_config('request.jwt.claims', json_build_object('sub', v_partner, 'role', 'authenticated')::text, true);
    perform public.accept_invitation(v_code, 'Sam');
  end if;
  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- 2) Historial (mismo proceso que seed_history.sql).
do $$
declare
  v_emails text[] := array['revisor.admin@casitapp.test', 'revisor.pareja@casitapp.test'];
  v_weeks constant integer := 4;
  v_members uuid[];
  v_hh_count integer;
  v_hh uuid;
  v_dow integer;
  v_tz text;
  v_cur date;
  v_start date;
  v_week uuid;
  v_i integer;
  v_k integer;
  v_idx integer;
  v_t record;
  v_quota integer;
  v_comp integer;
  v_half integer;
  v_roll integer;
  v_thr integer;
  v_source public.assignment_source;
  v_r record;
  v_other uuid;
  v_t0 timestamptz := now();
  v_done integer := 0;
begin
  select array_agg(m.id order by array_position(v_emails, lower(u.email))),
         count(distinct m.household_id), min(m.household_id::text)::uuid
    into v_members, v_hh_count, v_hh
    from public.members m join auth.users u on u.id = m.user_id
   where lower(u.email) = any (v_emails) and m.removed_at is null;
  if coalesce(array_length(v_members, 1), 0) <> 2 or v_hh_count <> 1 then
    raise exception 'Las dos cuentas (%) tienen que existir y estar en el mismo hogar', v_emails;
  end if;

  select h.week_start_dow, h.timezone into v_dow, v_tz from public.households h where h.id = v_hh;
  v_cur := (now() at time zone v_tz)::date;
  v_cur := v_cur - ((extract(dow from v_cur)::integer - v_dow + 7) % 7);

  -- Cada uno revisa al otro (en pareja ya viene así).
  insert into public.member_validators (member_id, validator_member_id)
    values (v_members[1], v_members[2]), (v_members[2], v_members[1]) on conflict do nothing;
  if not exists (select 1 from public.tasks t where t.household_id = v_hh and t.active) then
    perform public._load_default_catalog(v_hh);
  end if;

  for v_i in reverse v_weeks..1 loop
    v_start := v_cur - 7 * v_i;
    continue when exists (select 1 from public.weeks w where w.household_id = v_hh and w.start_date = v_start);
    insert into public.weeks (household_id, start_date, end_date, status)
      values (v_hh, v_start, v_start + 6, 'open') returning id into v_week;

    v_k := 0;
    for v_t in select t.* from public.tasks t where t.household_id = v_hh and t.active order by t.name loop
      v_k := v_k + 1;
      for v_idx in 1..2 loop
        v_quota := 0;
        v_source := 'assigned';
        if v_t.kind = 'assigned' then
          if (v_i + v_k) % 2 = v_idx - 1 then v_quota := v_t.weekly_quantity; end if;
        elsif v_t.kind = 'shared' then
          v_source := 'shared_quota';
          v_quota := case when v_idx = 1 then ceil(v_t.weekly_quantity / 2.0) else floor(v_t.weekly_quantity / 2.0) end;
        else
          v_source := 'free_taken';
          if abs(hashtext(v_i || v_t.id::text)) % 100 < 40 and abs(hashtext(v_t.id::text || v_i)) % 2 = v_idx - 1 then
            v_quota := least(1 + abs(hashtext(v_i::text || v_idx)) % 2, coalesce(v_t.max_per_week, 2));
          end if;
        end if;
        continue when v_quota < 1;

        v_roll := abs(hashtext(v_i::text || v_t.id::text || v_idx)) % 100;
        v_thr := case when v_idx = 1 then 3 else 8 end;   -- la segunda persona se descuida más
        v_comp := v_quota; v_half := 0;
        if v_roll < v_thr then
          v_comp := v_quota - 1;
          if v_roll < v_thr / 2 then v_half := 1; end if;
        end if;

        insert into public.week_assignments
          (week_id, task_id, member_id, source, quota, points_snapshot, priority_snapshot, self_done_count, completed_times, half_done_times)
        values (v_week, v_t.id, v_members[v_idx], v_source, v_quota, v_t.points_per_time, v_t.is_priority,
                v_comp + v_half, v_comp, v_half);
      end loop;
    end loop;

    insert into public.week_reviews (week_id, member_id)
      select distinct v_week, a.member_id from public.week_assignments a where a.week_id = v_week;
    update public.weeks set status = 'in_review' where id = v_week;
    for v_r in select r.id, r.member_id from public.week_reviews r where r.week_id = v_week order by r.member_id loop
      v_other := case when v_r.member_id = v_members[1] then v_members[2] else v_members[1] end;
      perform public.finalize_review(v_r.id, v_other, '[]'::jsonb, 'confirmed');
    end loop;
    v_done := v_done + 1;
  end loop;

  -- Que no lleguen al celular 12 semanas de avisos juntas.
  delete from public.notifications_outbox where created_at >= v_t0;
  raise notice 'Listo: % semanas cargadas en el hogar %', v_done, v_hh;
end;
$$;

-- 3) La semana en curso.
do $$
declare
  v_hh uuid;
  v_dow integer;
  v_tz text;
  v_today date;
begin
  select h.id, h.week_start_dow, h.timezone into v_hh, v_dow, v_tz
    from public.households h
    join public.members m on m.household_id = h.id and m.removed_at is null
    join auth.users u on u.id = m.user_id
   where lower(u.email) = 'revisor.admin@casitapp.test';
  v_today := (now() at time zone v_tz)::date;
  v_today := v_today - ((extract(isodow from v_today)::integer - v_dow + 7) % 7);
  if not exists (select 1 from public.weeks w where w.household_id = v_hh and w.start_date = v_today) then
    perform public._generate_week(v_hh, v_today);
  end if;
end;
$$;
