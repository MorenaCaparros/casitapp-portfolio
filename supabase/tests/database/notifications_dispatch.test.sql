-- Migración 18: despacho de notificaciones (secreto en Vault, cron).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev');
select vault.create_secret('https://ejemplo.invalid', 'project_url') as url_id \gset

select is((select count(*)::int from vault.secrets where name = 'notifications_secret'), 1, 'la base generó el secreto');
select is((select char_length(decrypted_secret) from vault.decrypted_secrets where name = 'notifications_secret'), 48, 'de 48 caracteres');
select is(public.verify_notifications_secret((select decrypted_secret from vault.decrypted_secrets where name = 'notifications_secret')), true,
  'el secreto correcto se acepta');
select is(public.verify_notifications_secret('otro'), false, 'uno incorrecto no');
select is(public.verify_notifications_secret(''), false, 'ni vacío');

select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.verify_notifications_secret('x')$$, '42501', null, 'un usuario no puede consultar el secreto');
select throws_ok($$select public.dispatch_notifications()$$, '42501', null, 'ni disparar el envío');
select tests.reset();

select lives_ok($$select public.dispatch_notifications()$$, 'sin avisos pendientes no hace nada (y con ellos no falla)');
-- el cron está programado
select * from finish();
rollback;
