-- Migración 11: has_pin(). La app necesita saber si el adulto ya tiene PIN antes de activar el
-- modo niño; member_pins no es legible desde el cliente (solo set_pin / verify_pin).

create function public.has_pin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.member_pins p
    join public.members m on m.id = p.member_id
    where m.user_id = (select auth.uid()) and m.removed_at is null
  );
$$;

revoke execute on function public.has_pin() from public, anon;
grant execute on function public.has_pin() to authenticated;
