-- Migración 18: despacho de notificaciones. Un cron llama cada minuto a la Edge Function `send-notifications`
-- solo si hay avisos pendientes. El secreto que autentica esa llamada lo genera la propia base (Vault) y
-- nunca sale de ella: la función se lo pregunta a la base con `verify_notifications_secret`.
--
-- Una vez por proyecto hay que guardar la dirección del proyecto (no es secreta):
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
-- Sin ella (por ejemplo en la base local) `dispatch_notifications` no hace nada.

create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'notifications_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(24), 'hex'),
      'notifications_secret',
      'Autentica las llamadas del cron a la Edge Function send-notifications'
    );
  end if;
end;
$$;

-- La Edge Function (service_role) pregunta si el secreto que recibió es el correcto.
create function public.verify_notifications_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select ds.decrypted_secret = p_secret from vault.decrypted_secrets ds where ds.name = 'notifications_secret'),
    false);
$$;

revoke execute on function public.verify_notifications_secret(text) from public, anon, authenticated;
grant execute on function public.verify_notifications_secret(text) to service_role;

create function public.dispatch_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  -- Nada pendiente: no se invoca la función.
  if not exists (select 1 from public.notifications_outbox where sent_at is null and attempts < 5) then
    return;
  end if;
  select ds.decrypted_secret into v_url from vault.decrypted_secrets ds where ds.name = 'project_url';
  select ds.decrypted_secret into v_secret from vault.decrypted_secrets ds where ds.name = 'notifications_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/send-notifications',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notifications-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;

revoke execute on function public.dispatch_notifications() from public, anon, authenticated;

select cron.schedule('dispatch_notifications', '* * * * *', $cron$select public.dispatch_notifications()$cron$);
