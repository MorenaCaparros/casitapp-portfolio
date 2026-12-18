-- Migraciones 4 y 5: RLS de tareas, semanas, asignaciones, puntos; integridad del ledger.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Fixtures ----------------------------------------------------------------------
select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin A
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto A
select tests.make_user('a0000000-0000-0000-0000-000000000003', 'tina@test.dev');  -- adolescente A
select tests.make_user('b0000000-0000-0000-0000-000000000001', 'carol@test.dev'); -- admin B

insert into public.households (id, name, template) values
  ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens'),
  ('11111111-0000-0000-0000-00000000000b', 'Hogar B', 'couple');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 'Tina', 'teen'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Kid', 'child'),
  ('22222222-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000001', 'Carol', 'admin');

insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity) values
  ('33333333-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'Lavar platos', 10, 'assigned', 7),
  ('33333333-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'Regar plantas', 5, 'assigned', 2);
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', '2026-11-16', '2026-11-22');
insert into public.weeks (id, household_id, start_date, end_date, status, closed_reason, closed_at) values
  ('44444444-0000-0000-0000-0000000000a0', '11111111-0000-0000-0000-00000000000a', '2026-11-09', '2026-11-15', 'closed', 'review', now());
insert into public.week_assignments (id, week_id, task_id, member_id, source, quota, points_snapshot) values
  ('55555555-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a1', 'assigned', 7, 10),
  ('55555555-0000-0000-0000-0000000000a2', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2', 'assigned', 7, 10),
  ('55555555-0000-0000-0000-0000000000a3', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a4', 'assigned', 7, 10),
  ('55555555-0000-0000-0000-0000000000a9', '44444444-0000-0000-0000-0000000000a0', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2', 'assigned', 7, 10);

-- Integridad (como postgres) ----------------------------------------------------------
select is((select completed_times from public.week_assignments where id = '55555555-0000-0000-0000-0000000000a2'), 7::smallint,
  'completed_times por defecto = quota');
select throws_ok($$insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, completed_times, half_done_times)
  values ('44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000a2', 'assigned', 2, 5, 2, 1)$$,
  '23514', null, 'completadas + a medias no pueden superar la cuota');
select throws_ok($$insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot)
  values ('44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2', 'assigned', 1, 10)$$,
  '23505', null, 'una asignación por (semana, tarea, miembro)');
select is((select count(*) from public.member_balances where member_id in (select id from public.members where household_id in ('11111111-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-00000000000b'))), 5::bigint, 'cada miembro nuevo nace con saldo');
select is((select count(*) from public.member_streaks where member_id in (select id from public.members where household_id in ('11111111-0000-0000-0000-00000000000a', '11111111-0000-0000-0000-00000000000b'))), 5::bigint, 'cada miembro nuevo nace con racha');
select throws_ok($$update public.member_balances set balance = -1 where member_id = '22222222-0000-0000-0000-0000000000a2'$$,
  '23514', null, 'el saldo no puede ser negativo');

insert into public.point_ledger (id, household_id, member_id, kind, raw_amount, applied_amount, idempotency_key) values
  ('66666666-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', '22222222-0000-0000-0000-0000000000a2', 'task', 70, 70, 'test:1');
select throws_ok($$update public.point_ledger set applied_amount = 1$$, '42501', null, 'el ledger no se actualiza');
select throws_ok($$delete from public.point_ledger$$, '42501', null, 'el ledger no se borra');
select throws_ok($$insert into public.point_ledger (household_id, member_id, kind, raw_amount, applied_amount, idempotency_key)
  values ('11111111-0000-0000-0000-00000000000a', '22222222-0000-0000-0000-0000000000a2', 'task', 70, 70, 'test:1')$$,
  '23505', null, 'idempotency_key único');

-- Anónimo y otro hogar ----------------------------------------------------------------------
select tests.anon();
select throws_ok($$select * from public.tasks$$, '42501', null, 'anon no lee tareas');
select throws_ok($$select * from public.point_ledger$$, '42501', null, 'anon no lee el ledger');

select tests.login('b0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.tasks) + (select count(*) from public.weeks) + (select count(*) from public.week_assignments)
  + (select count(*) from public.point_ledger) + (select count(*) from public.member_balances where member_id <> '22222222-0000-0000-0000-0000000000b1'),
  0::bigint, 'carol no ve nada del hogar A');

-- Lectura y escritura dentro del hogar ----------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select is((select count(*) from public.tasks), 2::bigint, 'bob ve las tareas');
select is((select count(*) from public.member_balances), 4::bigint, 'bob ve los saldos del hogar');
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a2'), 0::integer,
  'el saldo no cambia solo por existir un ledger (lo escribe el motor)');
select throws_ok($$insert into public.tasks (household_id, name, points_per_time, kind, weekly_quantity) values ('11111111-0000-0000-0000-00000000000a', 'X', 1, 'assigned', 1)$$,
  '42501', null, 'adulto no crea tareas');
select is(tests.rows_affected($$update public.tasks set points_per_time = 999$$), 0::bigint, 'adulto no edita tareas');
select throws_ok($$insert into public.point_ledger (household_id, member_id, kind, raw_amount, applied_amount, idempotency_key)
  values ('11111111-0000-0000-0000-00000000000a', '22222222-0000-0000-0000-0000000000a2', 'adjustment', 999, 999, 'hack')$$,
  '42501', null, 'nadie escribe el ledger desde el cliente');
select throws_ok($$update public.member_balances set balance = 9999$$, '42501', null, 'nadie escribe saldos desde el cliente');
select throws_ok($$insert into public.weeks (household_id, start_date, end_date) values ('11111111-0000-0000-0000-00000000000a', '2026-12-01', '2026-12-07')$$,
  '42501', null, 'nadie crea semanas desde el cliente');
select is(tests.rows_affected($$update public.week_assignments set self_done_count = 3 where id = '55555555-0000-0000-0000-0000000000a2'$$), 1::bigint,
  'bob marca su propio recordatorio');
select is(tests.rows_affected($$update public.week_assignments set self_done_count = 3 where id = '55555555-0000-0000-0000-0000000000a1'$$), 0::bigint,
  'bob no marca el de otro adulto');
select is(tests.rows_affected($$update public.week_assignments set self_done_count = 3 where id = '55555555-0000-0000-0000-0000000000a3'$$), 1::bigint,
  'un adulto marca por un niño');
select is(tests.rows_affected($$update public.week_assignments set self_done_count = 3 where id = '55555555-0000-0000-0000-0000000000a9'$$), 0::bigint,
  'no se marca en una semana cerrada');
select throws_ok($$update public.week_assignments set completed_times = 0 where id = '55555555-0000-0000-0000-0000000000a2'$$,
  '42501', null, 'el cliente no cambia completed_times (solo la revisión)');

select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.rows_affected($$update public.week_assignments set self_done_count = 3 where id = '55555555-0000-0000-0000-0000000000a3'$$), 0::bigint,
  'un adolescente no marca por un niño');

-- Admin -------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$insert into public.tasks (household_id, name, points_per_time, kind) values ('11111111-0000-0000-0000-00000000000a', 'Sacar la basura', 8, 'free')$$,
  'admin crea una tarea libre');
select throws_ok($$insert into public.tasks (household_id, name, points_per_time, kind) values ('11111111-0000-0000-0000-00000000000a', 'X', 1, 'assigned')$$,
  '23514', null, 'asignada sin cantidad semanal');
select throws_ok($$insert into public.tasks (household_id, name, points_per_time, kind, weekly_quantity) values ('11111111-0000-0000-0000-00000000000a', 'X', 1, 'free', 3)$$,
  '23514', null, 'libre con cantidad semanal');
select throws_ok($$update public.tasks set default_member_id = '22222222-0000-0000-0000-0000000000b1' where id = '33333333-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'default_member_id de otro hogar');
select throws_ok($$insert into public.task_participants (task_id, member_id) values ('33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000b1')$$,
  '23514', null, 'participante de otro hogar');

select * from finish();
rollback;
