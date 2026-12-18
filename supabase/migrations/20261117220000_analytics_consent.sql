-- Migración 16: consentimiento de analítica. Cada adulto decide si comparte datos anónimos de uso.
-- Solo admin y adulto pueden activarla (regla de privacidad: nunca para menores); cualquiera puede apagarla.
-- El UPDATE directo de members es solo del administrador, por eso va por RPC.

create function public.set_my_analytics(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member public.members;
begin
  select * into v_member from public.members m
    where m.user_id = (select auth.uid()) and m.removed_at is null;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_enabled and v_member.role not in ('admin', 'adult') then
    raise exception 'La analítica no se activa para menores' using errcode = '42501';
  end if;
  update public.members set analytics_enabled = coalesce(p_enabled, false) where id = v_member.id;
end;
$$;

revoke execute on function public.set_my_analytics(boolean) from public, anon;
grant execute on function public.set_my_analytics(boolean) to authenticated;
