-- Migración 4: tareas, semanas, modos, asignaciones, intercambios y revisiones + RLS.
-- Las escrituras de semanas, modos, asignaciones (salvo el recordatorio propio), intercambios
-- y revisiones van por RPC (migraciones 6 y 7); acá solo se concede lectura.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  icon text,
  effort public.task_effort not null default 'medium',
  points_per_time integer not null check (points_per_time >= 0),
  kind public.task_kind not null,
  weekly_quantity smallint check (weekly_quantity >= 1),
  is_priority boolean not null default false,
  rotation_enabled boolean not null default false,
  default_member_id uuid references public.members (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  -- Asignadas y compartidas tienen cantidad semanal; las libres no.
  constraint tasks_quantity_by_kind check (
    (kind = 'free' and weekly_quantity is null) or (kind <> 'free' and weekly_quantity is not null)
  ),
  constraint tasks_rotation_only_assigned check (rotation_enabled = false or kind = 'assigned')
);
create index tasks_household_idx on public.tasks (household_id);

create table public.task_participants (
  task_id uuid not null references public.tasks (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  quota_override smallint check (quota_override >= 0),
  primary key (task_id, member_id)
);
create index task_participants_member_idx on public.task_participants (member_id);

create table public.weeks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  status public.week_status not null default 'open',
  closed_reason public.week_close_reason,
  closed_at timestamptz,
  unique (household_id, start_date),
  check (end_date >= start_date),
  check ((status = 'closed') = (closed_at is not null))
);

create table public.member_week_modes (
  member_id uuid not null references public.members (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  mode public.availability_mode not null,
  set_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (member_id, week_id)
);
create index member_week_modes_week_idx on public.member_week_modes (week_id);

create table public.week_assignments (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.weeks (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  source public.assignment_source not null,
  quota smallint not null check (quota >= 0),
  points_snapshot integer not null check (points_snapshot >= 0),
  priority_snapshot boolean not null default false,
  self_done_count smallint not null default 0 check (self_done_count >= 0),
  -- Todo OK por defecto: si no se informa, completed_times = quota (trigger más abajo).
  completed_times smallint not null,
  half_done_times smallint not null default 0 check (half_done_times >= 0),
  review_comment text check (char_length(review_comment) <= 500),
  unique (week_id, task_id, member_id),
  constraint week_assignments_counts check (completed_times >= 0 and completed_times + half_done_times <= quota)
);
create index week_assignments_member_idx on public.week_assignments (member_id);
create index week_assignments_task_idx on public.week_assignments (task_id);

create table public.task_swaps (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.weeks (id) on delete cascade,
  from_assignment_id uuid not null references public.week_assignments (id) on delete cascade,
  to_assignment_id uuid not null references public.week_assignments (id) on delete cascade,
  proposed_by uuid references public.members (id) on delete set null,
  responded_by uuid references public.members (id) on delete set null,
  status public.swap_status not null default 'pending',
  created_at timestamptz not null default now(),
  check (from_assignment_id <> to_assignment_id)
);
create index task_swaps_week_idx on public.task_swaps (week_id);

create table public.week_reviews (
  id uuid primary key default gen_random_uuid(),
  week_id uuid not null references public.weeks (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  reviewed_by uuid references public.members (id) on delete set null,
  status public.review_status not null default 'pending',
  confirmed_at timestamptz,
  unique (week_id, member_id)
);
create index week_reviews_member_idx on public.week_reviews (member_id);

-- ---------------------------------------------------------------------------
-- Funciones auxiliares
-- ---------------------------------------------------------------------------

create function public.household_of_task(p_task_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select t.household_id from public.tasks t where t.id = p_task_id;
$$;

create function public.household_of_week(p_week_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select w.household_id from public.weeks w where w.id = p_week_id;
$$;

-- ¿El usuario actual puede actuar por este miembro? Él mismo, o un adulto/admin por un niño
-- (los niños no tienen cuenta: usan la sesión de un adulto, ADR 002).
create function public.can_act_as(p_member_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.id = p_member_id and m.removed_at is null
      and (
        m.user_id = (select auth.uid())
        or (m.role = 'child' and public.member_role_in(m.household_id) in ('admin', 'adult'))
      )
  );
$$;

revoke execute on function public.household_of_task(uuid), public.household_of_week(uuid), public.can_act_as(uuid)
  from public, anon;
grant execute on function public.household_of_task(uuid), public.household_of_week(uuid), public.can_act_as(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers de integridad
-- ---------------------------------------------------------------------------

-- Una tarea solo se puede asignar por defecto a un miembro activo del mismo hogar.
create function public.tasks_check_default_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.default_member_id is not null and not exists (
    select 1 from public.members m
    where m.id = new.default_member_id and m.household_id = new.household_id and m.removed_at is null
  ) then
    raise exception 'default_member_id tiene que ser un miembro activo del hogar' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger tasks_check_default_member
  before insert or update of default_member_id on public.tasks
  for each row execute function public.tasks_check_default_member();

-- Participantes: miembros activos del mismo hogar que la tarea.
create function public.task_participants_check()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.tasks t
    join public.members m on m.household_id = t.household_id
    where t.id = new.task_id and m.id = new.member_id and m.removed_at is null
  ) then
    raise exception 'El participante tiene que ser un miembro activo del hogar de la tarea' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger task_participants_check
  before insert or update on public.task_participants
  for each row execute function public.task_participants_check();

-- completed_times por defecto = quota (semana "Todo OK").
create function public.week_assignments_defaults()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.completed_times is null then
    new.completed_times := new.quota;
  end if;
  return new;
end;
$$;
create trigger week_assignments_defaults
  before insert on public.week_assignments
  for each row execute function public.week_assignments_defaults();

-- ---------------------------------------------------------------------------
-- RLS y permisos
-- ---------------------------------------------------------------------------

alter table public.tasks enable row level security;
alter table public.task_participants enable row level security;
alter table public.weeks enable row level security;
alter table public.member_week_modes enable row level security;
alter table public.week_assignments enable row level security;
alter table public.task_swaps enable row level security;
alter table public.week_reviews enable row level security;

revoke all on public.tasks, public.task_participants, public.weeks, public.member_week_modes,
  public.week_assignments, public.task_swaps, public.week_reviews
  from anon, authenticated;

-- tasks: todos ven; solo el admin configura.
grant select, delete on public.tasks to authenticated;
grant insert (household_id, name, icon, effort, points_per_time, kind, weekly_quantity, is_priority,
  rotation_enabled, default_member_id, active) on public.tasks to authenticated;
grant update (name, icon, effort, points_per_time, kind, weekly_quantity, is_priority,
  rotation_enabled, default_member_id, active) on public.tasks to authenticated;
create policy tasks_select on public.tasks for select to authenticated
  using (public.is_member_of(household_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.is_admin_of(household_id));
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_admin_of(household_id)) with check (public.is_admin_of(household_id));
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.is_admin_of(household_id));

-- task_participants
grant select, insert, delete on public.task_participants to authenticated;
grant update (quota_override) on public.task_participants to authenticated;
create policy task_participants_select on public.task_participants for select to authenticated
  using (public.is_member_of(public.household_of_task(task_id)));
create policy task_participants_insert on public.task_participants for insert to authenticated
  with check (public.is_admin_of(public.household_of_task(task_id)));
create policy task_participants_update on public.task_participants for update to authenticated
  using (public.is_admin_of(public.household_of_task(task_id)))
  with check (public.is_admin_of(public.household_of_task(task_id)));
create policy task_participants_delete on public.task_participants for delete to authenticated
  using (public.is_admin_of(public.household_of_task(task_id)));

-- Solo lectura para los miembros; las escrituras van por RPC.
grant select on public.weeks, public.member_week_modes, public.task_swaps, public.week_reviews to authenticated;
create policy weeks_select on public.weeks for select to authenticated
  using (public.is_member_of(household_id));
create policy member_week_modes_select on public.member_week_modes for select to authenticated
  using (public.is_member_of(public.household_of_week(week_id)));
create policy task_swaps_select on public.task_swaps for select to authenticated
  using (public.is_member_of(public.household_of_week(week_id)));
create policy week_reviews_select on public.week_reviews for select to authenticated
  using (public.is_member_of(public.household_of_week(week_id)));

-- week_assignments: todos ven; cada uno (o un adulto por un niño) marca su recordatorio mientras
-- la semana está abierta. completed/half_done/comentario solo los escribe confirm_review.
grant select on public.week_assignments to authenticated;
grant update (self_done_count) on public.week_assignments to authenticated;
create policy week_assignments_select on public.week_assignments for select to authenticated
  using (public.is_member_of(public.household_of_week(week_id)));
create policy week_assignments_update_self on public.week_assignments for update to authenticated
  using (
    public.can_act_as(member_id)
    and exists (select 1 from public.weeks w where w.id = week_id and w.status = 'open')
  )
  with check (public.can_act_as(member_id));
