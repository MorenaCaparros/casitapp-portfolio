-- Migración 27: resto de la revisión de seguridad (2026-11-28).
--  * Borrar la cuenta ya no deja el nombre ni el avatar en el hogar.
--  * No se puede borrar una recompensa con vales pedidos o aprobados (se perderían puntos ya pagados).
--  * Topes de largo de textos, de filas por hogar y de celulares por cuenta.

create or replace function public.delete_my_account()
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
      -- El historial del hogar se conserva, pero sin nada que identifique a la persona.
      update public.members
        set removed_at = now(), user_id = null, display_name = 'Ex integrante',
            avatar = null, color = null, birth_year = null, analytics_enabled = false
        where id = v_member.id;
      update public.week_assignments set review_comment = null
        where member_id = v_member.id and review_comment is not null;
      delete from public.member_pins where member_id = v_member.id;
      delete from public.member_validators
        where member_id = v_member.id or validator_member_id = v_member.id;
    end if;
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

-- Quienes ya habían borrado su cuenta quedan igual que a partir de ahora.
update public.members set display_name = 'Ex integrante', avatar = null, color = null, birth_year = null,
  analytics_enabled = false
  where removed_at is not null and user_id is null and role in ('admin', 'adult');

create function public.rewards_keep_open_vouchers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Si se está borrando el hogar entero (su fila ya no existe), la cascada sigue.
  if exists (select 1 from public.households h where h.id = old.household_id)
     and exists (select 1 from public.vouchers v where v.reward_id = old.id and v.status in ('requested', 'approved'))
  then
    raise exception 'Hay vales pedidos o sin usar de esta recompensa: usalos o cancelalos, o desactivala'
      using errcode = '23514';
  end if;
  return old;
end;
$$;
revoke execute on function public.rewards_keep_open_vouchers() from public, anon, authenticated;
create trigger rewards_keep_open_vouchers before delete on public.rewards
  for each row execute function public.rewards_keep_open_vouchers();

update public.members set avatar = left(avatar, 32) where char_length(avatar) > 32;
update public.members set color = left(color, 32) where char_length(color) > 32;
update public.tasks set icon = left(icon, 16) where char_length(icon) > 16;
update public.rewards set icon = left(icon, 16) where char_length(icon) > 16;
alter table public.members
  add constraint members_avatar_length check (char_length(avatar) <= 32),
  add constraint members_color_length check (char_length(color) <= 32);
alter table public.tasks add constraint tasks_icon_length check (char_length(icon) <= 16);
alter table public.rewards add constraint rewards_icon_length check (char_length(icon) <= 16);

-- Topes de filas por hogar: lejísimos del uso real, frenan un script que quiera llenar la base.
create function public.enforce_household_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max integer := tg_argv[0]::integer;
  v_count integer;
begin
  execute format('select count(*) from public.%I where household_id = $1', tg_table_name)
    into v_count using new.household_id;
  if v_count >= v_max then
    raise exception 'Se llegó al máximo del hogar (%)', v_max using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_household_limit() from public, anon, authenticated;
create trigger tasks_household_limit before insert on public.tasks
  for each row execute function public.enforce_household_limit('300');
create trigger rewards_household_limit before insert on public.rewards
  for each row execute function public.enforce_household_limit('200');
create trigger members_household_limit before insert on public.members
  for each row execute function public.enforce_household_limit('60');
create trigger invitations_household_limit before insert on public.invitations
  for each row execute function public.enforce_household_limit('500');

create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '28000';
  end if;
  if p_token is null or char_length(p_token) > 300 or p_token !~ '^Expo(nent)?PushToken\[[^]]+\]$' then
    raise exception 'Token inválido' using errcode = '22023';
  end if;
  -- Si el celular cambió de cuenta, el token pasa a la cuenta actual.
  insert into public.push_tokens (token, user_id, platform)
    values (p_token, (select auth.uid()), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
  -- Hasta 5 celulares por cuenta: sobra el que hace más que no se usa.
  delete from public.push_tokens t
    where t.user_id = (select auth.uid()) and t.token <> p_token and t.token not in (
      select o.token from public.push_tokens o
      where o.user_id = (select auth.uid()) and o.token <> p_token
      order by o.last_seen_at desc, o.token limit 4
    );
end;
$$;
