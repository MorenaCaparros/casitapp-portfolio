-- Migración 14: quien propone un intercambio no lo puede aceptar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_young_kids');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Kid', 'child');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity) values
  ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'Baño', 15, 'assigned', 1),
  ('33333333-0000-0000-0000-000000000002', '11111111-0000-0000-0000-00000000000a', 'Trapo', 10, 'assigned', 1),
  ('33333333-0000-0000-0000-000000000003', '11111111-0000-0000-0000-00000000000a', 'Barrer', 8, 'assigned', 1);
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', '2026-12-07', '2026-12-13');
insert into public.week_assignments (id, week_id, task_id, member_id, source, quota, points_snapshot) values
  ('55555555-0000-0000-0000-000000000001', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a1', 'assigned', 1, 15),
  ('55555555-0000-0000-0000-000000000002', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-000000000002', '22222222-0000-0000-0000-0000000000a4', 'assigned', 1, 10),
  ('55555555-0000-0000-0000-000000000003', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-000000000003', '22222222-0000-0000-0000-0000000000a2', 'assigned', 1, 8);

select tests.login('a0000000-0000-0000-0000-000000000001');
select public.propose_swap('55555555-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000002');
select tests.reset();
select id as to_kid from public.task_swaps where to_assignment_id = '55555555-0000-0000-0000-000000000002' \gset

select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.respond_swap(%L, true)$$, :'to_kid'), '42501', null,
  'el adulto que propuso no puede aceptar en nombre del niño');
select tests.reset();
select is((select status::text from public.task_swaps where id = :'to_kid'), 'pending', 'la propuesta sigue pendiente');
select is((select member_id from public.week_assignments where id = '55555555-0000-0000-0000-000000000001'),
  '22222222-0000-0000-0000-0000000000a1'::uuid, 'y la tarea sigue siendo de quien la propuso');

select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.respond_swap(%L, true)$$, :'to_kid'), 'otro adulto sí puede aceptar por el niño');
select tests.reset();
select is((select member_id from public.week_assignments where id = '55555555-0000-0000-0000-000000000001'),
  '22222222-0000-0000-0000-0000000000a4'::uuid, 'y ahí se cruzan las tareas');

-- Quien propone puede retirar la propuesta, aunque no pueda actuar por el destinatario.
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.propose_swap('55555555-0000-0000-0000-000000000003', '55555555-0000-0000-0000-000000000002');
select tests.reset();
select id as to_alice from public.task_swaps where from_assignment_id = '55555555-0000-0000-0000-000000000003' \gset
select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.respond_swap(%L, false)$$, :'to_alice'), 'quien propuso puede retirar su propuesta');
select tests.reset();
select is((select status::text from public.task_swaps where id = :'to_alice'), 'cancelled', 'y queda cancelada, no rechazada');

select * from finish();
rollback;
