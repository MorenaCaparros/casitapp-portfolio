-- Migración 17: tokens de push y bandeja de salida de notificaciones.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto, valida a Mica y a Alice
select tests.make_user('a0000000-0000-0000-0000-000000000003', 'tina@test.dev');  -- adolescente con cuenta, SIN token
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 'Tina', 'teen'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Mica', 'child');
insert into public.member_validators values
  ('22222222-0000-0000-0000-0000000000a4', '22222222-0000-0000-0000-0000000000a2'),
  ('22222222-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2');

-- Registro de tokens ------------------------------------------------------------------------------------------
select tests.anon();
select throws_ok($$select public.register_push_token('ExponentPushToken[aaaaaaaaaaaaaaaa]', 'ios')$$, '42501', null, 'anon no registra tokens');
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.register_push_token('ExponentPushToken[alice-token-0001]', 'ios')$$, 'alice registra su token');
select throws_ok($$select public.register_push_token('corto', 'ios')$$, '22023', null, 'token inválido');
select throws_ok($$select public.register_push_token('ExponentPushToken[alice-token-0002]', 'windows')$$, '23514', null, 'plataforma inválida');
select throws_ok($$select * from public.push_tokens$$, '42501', null, 'los tokens no se leen desde el cliente');
select throws_ok($$select * from public.notifications_outbox$$, '42501', null, 'la bandeja tampoco');
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.register_push_token('ExponentPushToken[bob-token-000001]', 'android');
select tests.reset();
select is((select count(*)::int from public.push_tokens), 2, 'dos tokens registrados');
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.register_push_token('ExponentPushToken[alice-token-0001]', 'android');
select tests.reset();
select is((select user_id from public.push_tokens where token = 'ExponentPushToken[alice-token-0001]'), 'a0000000-0000-0000-0000-000000000002'::uuid,
  'si el celular cambia de cuenta, el token pasa a la cuenta nueva');
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.unregister_push_token('ExponentPushToken[alice-token-0001]');
select tests.reset();
select is((select count(*)::int from public.push_tokens), 1, 'y se puede dar de baja (queda el de Bob)');
insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[alice-token-0003]', 'a0000000-0000-0000-0000-000000000001', 'ios');

-- Revisión pendiente: avisa al validador, sin nombres -------------------------------------------------------------------
insert into public.weeks (id, household_id, start_date, end_date, status) values
  ('44444444-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', '2026-11-02', '2026-11-08', 'in_review');
insert into public.week_reviews (id, week_id, member_id) values
  ('77777777-0000-0000-0000-0000000000a4', '44444444-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a4');
select is((select count(*)::int from public.notifications_outbox where kind = 'review_pending' and user_id = 'a0000000-0000-0000-0000-000000000002'), 1,
  'la revisión de Mica avisa a Bob (su validador)');
select is((select count(*)::int from public.notifications_outbox where kind = 'review_pending' and user_id <> 'a0000000-0000-0000-0000-000000000002'), 0,
  'y a nadie más');
select is((select count(*)::int from public.notifications_outbox where title || body ~* '(mica|alice|bob|tina)'), 0,
  'ningún texto lleva nombres');

-- Puntos acreditados: solo si la persona tiene cuenta y token --------------------------------------------------------------
insert into public.week_reviews (id, week_id, member_id) values
  ('77777777-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a1');
update public.week_reviews set status = 'confirmed' where id = '77777777-0000-0000-0000-0000000000a1';
select is((select count(*)::int from public.notifications_outbox where kind = 'points_credited' and user_id = 'a0000000-0000-0000-0000-000000000001'), 1,
  'al resolverse la revisión de Alice, se le avisa que se acreditaron sus puntos');
update public.week_reviews set status = 'confirmed' where id = '77777777-0000-0000-0000-0000000000a4';
select is((select count(*)::int from public.notifications_outbox where kind = 'points_credited'), 1,
  'Mica no tiene cuenta: no hay a quién avisarle');

-- Canje: avisa a los adultos con token, menos a quien pidió ---------------------------------------------------------------
insert into public.rewards (id, household_id, name, cost) values ('88888888-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'Helado', 10);
insert into public.vouchers (id, household_id, reward_id, requested_by, cost_snapshot) values
  ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', '88888888-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a2', 10);
select is((select array_agg(user_id)::text from public.notifications_outbox where kind = 'voucher_requested'),
  '{a0000000-0000-0000-0000-000000000001}', 'el pedido de Bob avisa a Alice, no a Bob');
select is((select count(*)::int from public.notifications_outbox where kind = 'voucher_requested' and user_id = 'a0000000-0000-0000-0000-000000000003'), 0,
  'ni a la adolescente (no es adulta ni tiene token)');
update public.vouchers set status = 'approved' where id = '99999999-0000-0000-0000-000000000001';
select is((select count(*)::int from public.notifications_outbox where kind = 'voucher_resolved' and user_id = 'a0000000-0000-0000-0000-000000000002'), 1,
  'al aprobarse, se le avisa a quien pidió');

-- Recordatorio de mitad de semana ---------------------------------------------------------------------------------------------
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity) values
  ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'Barrer', 8, 'assigned', 2);
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000a', '2026-12-07', '2026-12-13');
insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, self_done_count) values
  ('44444444-0000-0000-0000-0000000000b1', '33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a1', 'assigned', 2, 8, 0),
  ('44444444-0000-0000-0000-0000000000b1', '33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a2', 'assigned', 2, 8, 2);
select is(public.queue_midweek_reminders('2026-12-09 12:00:00+00'), 0, 'el miércoles todavía no avisa');
select is(public.queue_midweek_reminders('2026-12-10 23:00:00+00'), 1, 'el jueves a la tarde avisa a quien tiene tareas pendientes (Alice, no Bob)');
select is(public.queue_midweek_reminders('2026-12-11 23:00:00+00'), 0, 'y no se repite en la misma semana');

select * from finish();
rollback;
