-- Migración 13: take_free_task y request_voucher idempotentes con p_client_id (cola sin conexión).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto

insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult');
insert into public.tasks (id, household_id, name, points_per_time, kind) values
  ('33333333-0000-0000-0000-000000000005', '11111111-0000-0000-0000-00000000000a', 'Libre', 8, 'free');
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', current_date - 2, current_date + 4);
insert into public.rewards (id, household_id, name, cost, audience) values
  ('88888888-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'Helado', 40, 'all');
update public.member_balances set balance = 500 where member_id in ('22222222-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2');

select tests.login('a0000000-0000-0000-0000-000000000001');

-- take_free_task ---------------------------------------------------------------------------------------------
select is(
  public.take_free_task('33333333-0000-0000-0000-000000000005', 1, null, 'c0000000-0000-0000-0000-000000000001'),
  public.take_free_task('33333333-0000-0000-0000-000000000005', 1, null, 'c0000000-0000-0000-0000-000000000001'),
  'reintentar con el mismo id devuelve el mismo resultado');
select is((select quota::int from public.week_assignments where source = 'free_taken' and member_id = '22222222-0000-0000-0000-0000000000a1'), 1,
  'y la tarea libre se tomó una sola vez');
select lives_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000005', 1, null, 'c0000000-0000-0000-0000-000000000002')$$,
  'un id distinto es otra acción');
select is((select quota::int from public.week_assignments where source = 'free_taken' and member_id = '22222222-0000-0000-0000-0000000000a1'), 2,
  'y suma');

-- request_voucher --------------------------------------------------------------------------------------------------
select is(
  public.request_voucher('88888888-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000003'),
  public.request_voucher('88888888-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000003'),
  'pedir el vale dos veces con el mismo id devuelve el mismo vale');
select is((select count(*)::int from public.vouchers where requested_by = '22222222-0000-0000-0000-0000000000a1'), 1, 'y se creó un solo vale');
select lives_ok($$select public.request_voucher('88888888-0000-0000-0000-000000000001')$$, 'sin id sigue funcionando (sin idempotencia)');

-- Seguridad -------------------------------------------------------------------------------------------------------------
select throws_ok($$select * from public.processed_client_actions$$, '42501', null, 'la tabla de ids no se lee desde el cliente');
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.request_voucher('88888888-0000-0000-0000-000000000001', null, 'c0000000-0000-0000-0000-000000000003')$$,
  '23505', null, 'el id de otra persona no devuelve su resultado y no se puede reutilizar');

select * from finish();
rollback;
