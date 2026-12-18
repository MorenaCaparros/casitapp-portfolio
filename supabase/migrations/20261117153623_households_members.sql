-- Migración 2: hogares, miembros, validadores, PIN, invitaciones + funciones de pertenencia + RLS.
-- Contrato: docs/modelo-de-datos.md. Convención de permisos: cada tabla arranca sin privilegios
-- para anon/authenticated y se concede solo lo necesario (RLS + GRANT por columna).

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  template public.household_template not null,
  timezone text not null default 'America/Argentina/Buenos_Aires',
  week_start_dow smallint not null default 1 check (week_start_dow between 1 and 7),
  review_dow smallint not null default 7 check (review_dow between 1 and 7),
  review_deadline_offset interval not null default interval '1 day 23 hours 59 minutes',
  created_at timestamptz not null default now()
);

create table public.household_rules (
  household_id uuid primary key references public.households (id) on delete cascade,
  half_done_pct smallint not null default 50 check (half_done_pct between 0 and 100),
  penalty_enabled boolean not null default true,
  incomplete_pct smallint not null default 50 check (incomplete_pct between 0 and 100),
  priority_incomplete_pct smallint not null default 100 check (priority_incomplete_pct between 0 and 100),
  max_busy_weeks_per_month smallint check (max_busy_weeks_per_month >= 0),
  allow_teen_accounts boolean not null default true
);

create table public.streak_bonus_tiers (
  household_id uuid not null references public.households (id) on delete cascade,
  weeks smallint not null check (weeks >= 1),
  bonus_pct smallint not null check (bonus_pct between 0 and 100),
  primary key (household_id, weeks)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role public.member_role not null,
  avatar text,
  color text,
  birth_year smallint check (birth_year between 1900 and 2200),
  analytics_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  -- Los niños nunca tienen cuenta; adultos y admins siempre (salvo que se hayan dado de baja).
  constraint members_child_without_account check (role <> 'child' or user_id is null),
  constraint members_adult_with_account check (role not in ('admin', 'adult') or user_id is not null or removed_at is not null),
  -- Analítica apagada para menores (regla de privacidad de CLAUDE.md).
  constraint members_no_analytics_for_minors check (role in ('admin', 'adult') or analytics_enabled = false),
  unique (household_id, user_id)
);
-- En v1 una cuenta pertenece a un solo hogar.
create unique index members_one_active_household_per_user on public.members (user_id)
  where user_id is not null and removed_at is null;
create index members_household_idx on public.members (household_id);

create table public.member_pins (
  member_id uuid primary key references public.members (id) on delete cascade,
  pin_hash text not null,
  failed_attempts smallint not null default 0,
  locked_until timestamptz
);

create table public.member_validators (
  member_id uuid not null references public.members (id) on delete cascade,
  validator_member_id uuid not null references public.members (id) on delete cascade,
  primary key (member_id, validator_member_id),
  check (member_id <> validator_member_id)
);
create index member_validators_validator_idx on public.member_validators (validator_member_id);

-- Código aleatorio sin caracteres ambiguos (sin 0/O, 1/I/L). 10 caracteres de 31 = ~49 bits.
create function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(10);
  result text := '';
  i int;
begin
  for i in 0..9 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return result;
end;
$$;

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  code text not null unique default public.generate_invite_code() check (char_length(code) >= 10),
  role public.member_role not null check (role in ('adult', 'teen')),
  target_member_id uuid references public.members (id) on delete cascade,
  created_by uuid references public.members (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  max_uses smallint not null default 1 check (max_uses >= 1),
  uses smallint not null default 0 check (uses >= 0),
  created_at timestamptz not null default now()
);
create index invitations_household_idx on public.invitations (household_id);

-- ---------------------------------------------------------------------------
-- Funciones de pertenencia (security definer, estables, sin recursión entre policies)
-- ---------------------------------------------------------------------------

create function public.is_member_of(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.household_id = p_household_id
      and m.user_id = (select auth.uid())
      and m.removed_at is null
  );
$$;

create function public.member_role_in(p_household_id uuid)
returns public.member_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.members m
  where m.household_id = p_household_id
    and m.user_id = (select auth.uid())
    and m.removed_at is null;
$$;

create function public.is_admin_of(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.member_role_in(p_household_id) = 'admin', false);
$$;

create function public.current_member_in(p_household_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.members m
  where m.household_id = p_household_id
    and m.user_id = (select auth.uid())
    and m.removed_at is null;
$$;

create function public.household_of_member(p_member_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.household_id from public.members m where m.id = p_member_id;
$$;

-- ¿El usuario actual es validador asignado del miembro p_member_id?
create function public.is_validator_of(p_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.member_validators mv
    join public.members v on v.id = mv.validator_member_id
    where mv.member_id = p_member_id
      and v.user_id = (select auth.uid())
      and v.removed_at is null
  );
$$;

revoke execute on function
  public.is_member_of(uuid), public.member_role_in(uuid), public.is_admin_of(uuid),
  public.current_member_in(uuid), public.household_of_member(uuid), public.is_validator_of(uuid),
  public.generate_invite_code()
  from public, anon;
grant execute on function
  public.is_member_of(uuid), public.member_role_in(uuid), public.is_admin_of(uuid),
  public.current_member_in(uuid), public.household_of_member(uuid), public.is_validator_of(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers de integridad
-- ---------------------------------------------------------------------------

-- Zona horaria IANA válida.
create function public.households_validate_timezone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.timezone) then
    raise exception 'Zona horaria inválida: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger households_validate_timezone
  before insert or update of timezone on public.households
  for each row execute function public.households_validate_timezone();

-- El hogar nunca se queda sin un admin activo.
create function public.members_keep_an_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and old.removed_at is null
     and (new.role <> 'admin' or new.removed_at is not null) then
    if not exists (
      select 1 from public.members m
      where m.household_id = old.household_id and m.id <> old.id
        and m.role = 'admin' and m.removed_at is null
    ) then
      raise exception 'El hogar tiene que conservar al menos un administrador' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger members_keep_an_admin
  before update of role, removed_at on public.members
  for each row execute function public.members_keep_an_admin();

-- Validadores: ambos del mismo hogar. Un niño no valida.
create function public.member_validators_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.members;
  v_validator public.members;
begin
  select * into v_member from public.members where id = new.member_id;
  select * into v_validator from public.members where id = new.validator_member_id;
  if v_member.household_id is distinct from v_validator.household_id then
    raise exception 'El validador tiene que ser del mismo hogar' using errcode = '23514';
  end if;
  if v_validator.role = 'child' then
    raise exception 'Un niño no puede ser validador' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger member_validators_check
  before insert or update on public.member_validators
  for each row execute function public.member_validators_check();

-- Invitaciones: quién la crea, rol coherente con el perfil a reclamar.
create function public.invitations_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.members;
begin
  new.created_by := public.current_member_in(new.household_id);
  new.uses := 0;
  if new.target_member_id is not null then
    select * into v_target from public.members where id = new.target_member_id;
    if v_target.household_id is distinct from new.household_id
       or v_target.user_id is not null or v_target.removed_at is not null
       or v_target.role <> 'teen' or new.role <> 'teen' then
      raise exception 'target_member_id tiene que ser un perfil de adolescente sin cuenta del mismo hogar'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger invitations_before_insert
  before insert on public.invitations
  for each row execute function public.invitations_before_insert();

-- ---------------------------------------------------------------------------
-- RLS y permisos (todo desactivado por defecto; se concede lo mínimo)
-- ---------------------------------------------------------------------------

alter table public.households enable row level security;
alter table public.household_rules enable row level security;
alter table public.streak_bonus_tiers enable row level security;
alter table public.members enable row level security;
alter table public.member_pins enable row level security;
alter table public.member_validators enable row level security;
alter table public.invitations enable row level security;

revoke all on public.households, public.household_rules, public.streak_bonus_tiers,
  public.members, public.member_pins, public.member_validators, public.invitations
  from anon, authenticated;

-- households: ver (miembros), editar configuración (admin). Alta y baja solo por RPC.
grant select on public.households to authenticated;
grant update (name, template, timezone, week_start_dow, review_dow, review_deadline_offset)
  on public.households to authenticated;
create policy households_select on public.households for select to authenticated
  using (public.is_member_of(id));
create policy households_update on public.households for update to authenticated
  using (public.is_admin_of(id)) with check (public.is_admin_of(id));

-- household_rules
grant select on public.household_rules to authenticated;
grant update (half_done_pct, penalty_enabled, incomplete_pct, priority_incomplete_pct,
  max_busy_weeks_per_month, allow_teen_accounts) on public.household_rules to authenticated;
create policy household_rules_select on public.household_rules for select to authenticated
  using (public.is_member_of(household_id));
create policy household_rules_update on public.household_rules for update to authenticated
  using (public.is_admin_of(household_id)) with check (public.is_admin_of(household_id));

-- streak_bonus_tiers
grant select, insert, delete on public.streak_bonus_tiers to authenticated;
grant update (bonus_pct) on public.streak_bonus_tiers to authenticated;
create policy streak_bonus_tiers_select on public.streak_bonus_tiers for select to authenticated
  using (public.is_member_of(household_id));
create policy streak_bonus_tiers_insert on public.streak_bonus_tiers for insert to authenticated
  with check (public.is_admin_of(household_id));
create policy streak_bonus_tiers_update on public.streak_bonus_tiers for update to authenticated
  using (public.is_admin_of(household_id)) with check (public.is_admin_of(household_id));
create policy streak_bonus_tiers_delete on public.streak_bonus_tiers for delete to authenticated
  using (public.is_admin_of(household_id));

-- members: el admin crea perfiles sin cuenta (niños/adolescentes); user_id y removed_at
-- solo los toca el servidor (accept_invitation / remove_member).
grant select on public.members to authenticated;
grant insert (household_id, display_name, role, avatar, color, birth_year) on public.members to authenticated;
grant update (display_name, role, avatar, color, birth_year, analytics_enabled) on public.members to authenticated;
create policy members_select on public.members for select to authenticated
  using (public.is_member_of(household_id));
create policy members_insert on public.members for insert to authenticated
  with check (public.is_admin_of(household_id) and role in ('child', 'teen') and user_id is null);
create policy members_update on public.members for update to authenticated
  using (public.is_admin_of(household_id)) with check (public.is_admin_of(household_id));

-- member_pins: sin grants ni policies. Solo set_pin() / verify_pin() (security definer).

-- member_validators
grant select, insert, delete on public.member_validators to authenticated;
create policy member_validators_select on public.member_validators for select to authenticated
  using (public.is_member_of(public.household_of_member(member_id)));
create policy member_validators_insert on public.member_validators for insert to authenticated
  with check (public.is_admin_of(public.household_of_member(member_id)));
create policy member_validators_delete on public.member_validators for delete to authenticated
  using (public.is_admin_of(public.household_of_member(member_id)));

-- invitations: solo los admins ven los códigos. accept_invitation() es security definer.
grant select, delete on public.invitations to authenticated;
grant insert (household_id, role, target_member_id, expires_at, max_uses) on public.invitations to authenticated;
create policy invitations_select on public.invitations for select to authenticated
  using (public.is_admin_of(household_id));
create policy invitations_insert on public.invitations for insert to authenticated
  with check (public.is_admin_of(household_id));
create policy invitations_delete on public.invitations for delete to authenticated
  using (public.is_admin_of(household_id));
