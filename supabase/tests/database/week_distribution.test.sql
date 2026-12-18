-- Migración 12: las tareas asignadas con rotación se reparten entre varias personas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev');
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', null, 'Teo', 'teen'),
  ('22222222-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', null, 'Nina', 'child'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Leo', 'child');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity, rotation_enabled) values
  ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'T1', 10, 'assigned', 1, true),
  ('33333333-0000-0000-0000-000000000002', '11111111-0000-0000-0000-00000000000a', 'T2', 10, 'assigned', 1, true),
  ('33333333-0000-0000-0000-000000000003', '11111111-0000-0000-0000-00000000000a', 'T3', 10, 'assigned', 1, true),
  ('33333333-0000-0000-0000-000000000004', '11111111-0000-0000-0000-00000000000a', 'T4', 10, 'assigned', 1, true);

select public._generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-16');
select public._generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-23');
select public._generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-30');
select public._generate_week('11111111-0000-0000-0000-00000000000a', '2026-12-07');

select is((select count(distinct a.member_id)::int from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16'), 4,
  '4 tareas rotativas y 4 personas: cada una recibe una (semana 1)');
select is((select count(distinct a.member_id)::int from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-23'), 4,
  'semana 2: también repartidas entre las 4 personas');
select is((select max(c)::int from (select count(*) c from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' group by a.member_id) x), 1,
  'nadie acumula más de una tarea cuando hay tantas personas como tareas');
select isnt(
  (select a.member_id from public.week_assignments a join public.weeks w on w.id = a.week_id
    where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' and a.task_id = '33333333-0000-0000-0000-000000000001'),
  (select a.member_id from public.week_assignments a join public.weeks w on w.id = a.week_id
    where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-23' and a.task_id = '33333333-0000-0000-0000-000000000001'),
  'la rotación sigue: la misma tarea cambia de dueño la semana siguiente');
select is((select count(distinct a.member_id)::int from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and a.task_id = '33333333-0000-0000-0000-000000000001'), 4,
  'en 4 semanas consecutivas la misma tarea pasa por las 4 personas');

select public._generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-16');
select is((select count(*)::int from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16'), 4,
  'generar otra vez no duplica');

select * from finish();
rollback;
