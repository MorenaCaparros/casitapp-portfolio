-- Migración 9: borrado de la propia cuenta (lo exigen las tiendas).
--
-- Reglas:
--  * Si sos el único admin y quedan otros miembros con cuenta, primero hay que nombrar otro admin.
--  * Tu perfil se da de baja (el historial de puntos del hogar se conserva) y se borra tu usuario de auth.
--  * Si en el hogar no queda nadie con cuenta, se borra el hogar entero (los perfiles de niños sin cuenta
--    no pueden quedar huérfanos).

create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.members;
  v_other_accounts integer;
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '28000';
  end if;

  select * into v_member from public.members m where m.user_id = v_uid and m.removed_at is null;
  if found then
    select count(*) into v_other_accounts from public.members m
      where m.household_id = v_member.household_id and m.removed_at is null
        and m.user_id is not null and m.id <> v_member.id;

    if v_member.role = 'admin' and v_other_accounts > 0 and not exists (
      select 1 from public.members m
      where m.household_id = v_member.household_id and m.removed_at is null
        and m.role = 'admin' and m.id <> v_member.id
    ) then
      raise exception 'Nombrá a otro administrador antes de borrar tu cuenta' using errcode = '23514';
    end if;

    if v_other_accounts = 0 then
      delete from public.households where id = v_member.household_id;
    else
      update public.members set removed_at = now(), user_id = null where id = v_member.id;
      delete from public.member_pins where member_id = v_member.id;
      delete from public.member_validators
        where member_id = v_member.id or validator_member_id = v_member.id;
    end if;
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
