-- Migración 15: tope semanal de libres, cierre automático sin libres sin revisar y tope de ausente.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin, valida a Bob
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'couple');
insert into public.household_rules (household_id, max_away_weeks_per_month) values ('11111111-0000-0000-0000-00000000000a', 1);
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult');
insert into public.member_validators values ('22222222-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000a1');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity, max_per_week) values
  ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'Auto', 15, 'free', null, 2),
  ('33333333-0000-0000-0000-000000000002', '11111111-0000-0000-0000-00000000000a', 'Plantas', 3, 'free', null, null),
  ('33333333-0000-0000-0000-000000000003', '11111111-0000-0000-0000-00000000000a', 'Barrer', 10, 'assigned', 1, null);
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', current_date - 2, current_date + 4);

-- Tope semanal de libres ------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000001', 2)$$, 'tomar una libre hasta el tope');
select throws_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000001', 1)$$, '23514', null, 'una más supera el tope semanal');
select is((select quota::int from public.week_assignments where task_id = '33333333-0000-0000-0000-000000000001' and member_id = '22222222-0000-0000-0000-0000000000a1'),
  2, 'quedó en el máximo');
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000001', 3)$$, '23514', null, 'pedir de una más que el tope tampoco');
select lives_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000001', 2)$$, 'el tope es por persona: Bob también puede 2');
select lives_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000002', 40)$$, 'una libre sin tope no tiene límite semanal');
select tests.reset();
select throws_ok($$update public.tasks set max_per_week = 2 where id = '33333333-0000-0000-0000-000000000003'$$, '23514', null,
  'el tope solo existe para las libres');

-- Cierre automático: las libres sin revisar no se acreditan ------------------------------------------------------
insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot) values
  ('44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-000000000003', '22222222-0000-0000-0000-0000000000a1', 'assigned', 1, 10),
  ('44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-000000000003', '22222222-0000-0000-0000-0000000000a2', 'assigned', 1, 10);
update public.weeks set status = 'in_review' where id = '44444444-0000-0000-0000-0000000000a1';
insert into public.week_reviews (id, week_id, member_id) values
  ('77777777-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a1'),
  ('77777777-0000-0000-0000-0000000000a2', '44444444-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2');

select public.finalize_review('77777777-0000-0000-0000-0000000000a1', null, null, 'auto_closed');
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a1'), 10,
  'cierre automático: acredita la asignada (10) pero no las 2 libres (30)');
select is((select completed_times::int from public.week_assignments where task_id = '33333333-0000-0000-0000-000000000001' and member_id = '22222222-0000-0000-0000-0000000000a1'),
  0, 'y en el historial las libres sin revisar quedan en 0');
select is((select current_weeks::int from public.member_streaks where member_id = '22222222-0000-0000-0000-0000000000a1'), 1,
  'las libres sin revisar no cortan la racha');

select tests.login('a0000000-0000-0000-0000-000000000001');
select public.confirm_review('77777777-0000-0000-0000-0000000000a2');
select tests.reset();
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a2'), 10 + 2 * 15 + 40 * 3,
  'con revisión, las libres sí se acreditan (10 + 30 + 120)');

-- Tope de ausente -----------------------------------------------------------------------------------------------------
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000a', '2027-03-01', '2027-03-07'),
  ('44444444-0000-0000-0000-0000000000b2', '11111111-0000-0000-0000-00000000000a', '2027-03-08', '2027-03-14');
select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.set_availability('22222222-0000-0000-0000-0000000000a2', '44444444-0000-0000-0000-0000000000b1', 'away')$$,
  'primera semana ausente del mes');
select throws_ok($$select public.set_availability('22222222-0000-0000-0000-0000000000a2', '44444444-0000-0000-0000-0000000000b2', 'away')$$,
  '23514', null, 'la segunda supera el tope de ausente');

select * from finish();
rollback;
