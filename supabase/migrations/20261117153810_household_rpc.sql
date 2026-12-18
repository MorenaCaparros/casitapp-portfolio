-- Migración 3: RPC del hogar (alta, invitaciones, PIN, bajas). Todas security definer con
-- search_path vacío; validan auth.uid() y permisos adentro.

-- create_household: crea hogar, reglas, tramos de racha y al creador como admin.
-- (Se agregó p_display_name al contrato: el admin necesita un nombre.)
create function public.create_household(
  p_name text,
  p_template public.household_template,
  p_timezone text default 'America/Argentina/Buenos_Aires',
  p_display_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_household_id uuid;
  v_display text;
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '28000';
  end if;
  if exists (select 1 from public.members m where m.user_id = v_uid and m.removed_at is null) then
    raise exception 'Esta cuenta ya pertenece a un hogar' using errcode = '23505';
  end if;

  select coalesce(nullif(btrim(p_display_name), ''), nullif(split_part(u.email, '@', 1), ''), 'Admin')
    into v_display from auth.users u where u.id = v_uid;

  insert into public.households (name, template, timezone)
    values (p_name, p_template, coalesce(p_timezone, 'America/Argentina/Buenos_Aires'))
    returning id into v_household_id;
  insert into public.household_rules (household_id) values (v_household_id);
  insert into public.streak_bonus_tiers (household_id, weeks, bonus_pct)
    values (v_household_id, 1, 0), (v_household_id, 2, 10), (v_household_id, 3, 20), (v_household_id, 4, 30);
  insert into public.members (household_id, user_id, display_name, role)
    values (v_household_id, v_uid, coalesce(v_display, 'Admin'), 'admin');

  return v_household_id;
end;
$$;

-- accept_invitation: suma al usuario como adult/teen, o le asigna el perfil target_member_id.
create function public.accept_invitation(p_code text, p_display_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invitations;
  v_target public.members;
  v_member_id uuid;
  v_display text;
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '28000';
  end if;
  if exists (select 1 from public.members m where m.user_id = v_uid and m.removed_at is null) then
    raise exception 'Esta cuenta ya pertenece a un hogar' using errcode = '23505';
  end if;

  select * into v_inv from public.invitations i where i.code = upper(btrim(p_code)) for update;
  -- Mensaje único para código inexistente, vencido o agotado: no filtra información.
  if not found or v_inv.expires_at <= now() or v_inv.uses >= v_inv.max_uses then
    raise exception 'Invitación inválida o vencida' using errcode = '22023';
  end if;

  if v_inv.role = 'teen' and not exists (
    select 1 from public.household_rules r where r.household_id = v_inv.household_id and r.allow_teen_accounts
  ) then
    raise exception 'Este hogar no permite cuentas de adolescentes' using errcode = '42501';
  end if;

  if v_inv.target_member_id is not null then
    select * into v_target from public.members m where m.id = v_inv.target_member_id for update;
    if not found or v_target.user_id is not null or v_target.removed_at is not null then
      raise exception 'Invitación inválida o vencida' using errcode = '22023';
    end if;
    update public.members set user_id = v_uid where id = v_target.id;
    v_member_id := v_target.id;
  else
    select coalesce(nullif(btrim(p_display_name), ''), nullif(split_part(u.email, '@', 1), ''), 'Miembro')
      into v_display from auth.users u where u.id = v_uid;
    insert into public.members (household_id, user_id, display_name, role)
      values (v_inv.household_id, v_uid, coalesce(v_display, 'Miembro'), v_inv.role)
      returning id into v_member_id;
  end if;

  update public.invitations set uses = uses + 1 where id = v_inv.id;
  return v_member_id;
end;
$$;

-- set_pin: PIN de 4 a 6 dígitos para volver de un perfil de niño a un adulto.
create function public.set_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.members;
begin
  select * into v_member from public.members m
    where m.user_id = v_uid and m.removed_at is null and m.role in ('admin', 'adult');
  if not found then
    raise exception 'Solo los adultos pueden tener PIN' using errcode = '42501';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then
    raise exception 'El PIN tiene que tener de 4 a 6 dígitos' using errcode = '22023';
  end if;
  insert into public.member_pins (member_id, pin_hash)
    values (v_member.id, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (member_id) do update
    set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null;
end;
$$;

-- verify_pin: solo se puede verificar el PIN propio. 5 fallos bloquean 15 minutos
-- (mientras está bloqueado devuelve false sin sumar intentos).
create function public.verify_pin(p_member_id uuid, p_pin text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pin public.member_pins;
begin
  if not exists (
    select 1 from public.members m
    where m.id = p_member_id and m.user_id = v_uid and m.removed_at is null
  ) then
    raise exception 'Solo se puede verificar el PIN propio' using errcode = '42501';
  end if;

  select * into v_pin from public.member_pins p where p.member_id = p_member_id for update;
  if not found then
    return false;
  end if;
  if v_pin.locked_until is not null and v_pin.locked_until > now() then
    return false;
  end if;

  if p_pin is not null and v_pin.pin_hash = extensions.crypt(p_pin, v_pin.pin_hash) then
    update public.member_pins set failed_attempts = 0, locked_until = null where member_id = p_member_id;
    return true;
  end if;

  update public.member_pins
    set failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
        locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else null end
    where member_id = p_member_id;
  return false;
end;
$$;

-- remove_member: baja lógica (admin). Se desvincula la cuenta y se limpian PIN y validadores.
-- Tareas pendientes y semanas abiertas se reasignan en la etapa del ciclo semanal (migración 7).
create function public.remove_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.members;
begin
  select * into v_member from public.members m where m.id = p_member_id for update;
  if not found or not public.is_admin_of(v_member.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_member.removed_at is not null then
    return;
  end if;

  update public.members set removed_at = now(), user_id = null where id = p_member_id;
  delete from public.member_pins where member_id = p_member_id;
  delete from public.member_validators
    where member_id = p_member_id or validator_member_id = p_member_id;
end;
$$;

revoke execute on function
  public.create_household(text, public.household_template, text, text),
  public.accept_invitation(text, text),
  public.set_pin(text),
  public.verify_pin(uuid, text),
  public.remove_member(uuid)
  from public, anon;
grant execute on function
  public.create_household(text, public.household_template, text, text),
  public.accept_invitation(text, text),
  public.set_pin(text),
  public.verify_pin(uuid, text),
  public.remove_member(uuid)
  to authenticated;
