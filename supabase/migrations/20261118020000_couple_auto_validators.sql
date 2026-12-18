-- Migración 20: en un hogar de pareja, al sumarse el segundo adulto cada uno pasa a revisar al otro.
-- (Reemplaza accept_invitation de la migración 3; lo demás no cambia.)

create or replace function public.accept_invitation(p_code text, p_display_name text default null)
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
  v_template public.household_template;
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

  -- Pareja: al sumarse otro adulto, cada uno revisa al otro automáticamente (si no hay validadores, la semana
  -- se cierra sola como Todo OK y nadie revisa nada). Se puede cambiar después en "¿Quién revisa a quién?".
  select h.template into v_template from public.households h where h.id = v_inv.household_id;
  if v_template = 'couple' and v_inv.role = 'adult' then
    insert into public.member_validators (member_id, validator_member_id)
      select v_member_id, o.id from public.members o
        where o.household_id = v_inv.household_id and o.id <> v_member_id
          and o.removed_at is null and o.role in ('admin', 'adult')
      union
      select o.id, v_member_id from public.members o
        where o.household_id = v_inv.household_id and o.id <> v_member_id
          and o.removed_at is null and o.role in ('admin', 'adult')
    on conflict do nothing;
  end if;

  update public.invitations set uses = uses + 1 where id = v_inv.id;
  return v_member_id;
end;
$$;
