-- Migración 22: revisión anticipada ("Revisar ahora").
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- Todas las fechas salen del lunes de esta semana: el test da lo mismo cualquier día que se corra.
select date_trunc('week', current_date)::date as mon \gset

-- ========================= Escenario 1: hogar de Ana, Bruno y Carla =========================
select tests.make_user('a0000000-0000-0000-0000-000000000001', 'ana@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bruno@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000003', 'carla@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000004', 'sinhogar@test.dev');

insert into public.households (id, name, template) values
  ('11111111-0000-0000-0000-00000000000a', 'Hogar 1', 'family_teens'),
  ('11111111-0000-0000-0000-00000000000b', 'Hogar 2', 'couple'),
  ('11111111-0000-0000-0000-00000000000c', 'Hogar 3', 'couple');
insert into public.household_rules (household_id) values
  ('11111111-0000-0000-0000-00000000000a'), ('11111111-0000-0000-0000-00000000000b'), ('11111111-0000-0000-0000-00000000000c');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Ana', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bruno', 'adult'),
  ('22222222-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 'Carla', 'adult');
insert into public.member_validators (member_id, validator_member_id) values
  ('22222222-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2'),
  ('22222222-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000a1');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity) values
  ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'Ta', 10, 'assigned', 2),
  ('33333333-0000-0000-0000-000000000002', '11111111-0000-0000-0000-00000000000a', 'Tb', 10, 'assigned', 3),
  ('33333333-0000-0000-0000-000000000003', '11111111-0000-0000-0000-00000000000a', 'Tc', 10, 'assigned', 1);
insert into public.tasks (id, household_id, name, points_per_time, kind) values
  ('33333333-0000-0000-0000-0000000000f1', '11111111-0000-0000-0000-00000000000a', 'Libre', 5, 'free');
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', :'mon'::date, :'mon'::date + 6),
  ('44444444-0000-0000-0000-0000000000a9', '11111111-0000-0000-0000-00000000000a', :'mon'::date + 14, :'mon'::date + 20),
  ('44444444-0000-0000-0000-0000000000a8', '11111111-0000-0000-0000-00000000000a', :'mon'::date - 56, :'mon'::date - 50);
insert into public.week_assignments (id, week_id, task_id, member_id, source, quota, points_snapshot) values
  ('55555555-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a1', 'assigned', 2, 10),
  ('55555555-0000-0000-0000-0000000000a2', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-000000000002', '22222222-0000-0000-0000-0000000000a2', 'assigned', 3, 10),
  ('55555555-0000-0000-0000-0000000000a3', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-000000000003', '22222222-0000-0000-0000-0000000000a3', 'assigned', 1, 10),
  ('55555555-0000-0000-0000-0000000000a9', '44444444-0000-0000-0000-0000000000a9', '33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a1', 'assigned', 2, 10);
insert into public.push_tokens (token, user_id, platform) values
  ('ExponentPushToken[ana-token-000001]', 'a0000000-0000-0000-0000-000000000001', 'ios'),
  ('ExponentPushToken[bruno-token-0001]', 'a0000000-0000-0000-0000-000000000002', 'android'),
  ('ExponentPushToken[carla-token-0001]', 'a0000000-0000-0000-0000-000000000003', 'android');

-- Un intercambio pendiente antes de la revisión (Bruno ofrece su tarea a Ana).
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.propose_swap('55555555-0000-0000-0000-0000000000a2', '55555555-0000-0000-0000-0000000000a1');
select tests.reset();

-- ------------------------------------ Quién puede ------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000003');
select throws_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1')$$, '42501', null,
  'quien no es validador no puede revisar');
select tests.login('a0000000-0000-0000-0000-000000000004');
select throws_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1')$$, '42501', null,
  'ni alguien de afuera del hogar');
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a9')$$, '55000', null,
  'una semana que todavía no empezó no se revisa');
select throws_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a8')$$, '22023', null,
  'si la persona no tiene tareas esa semana, no hay nada que revisar');

-- ------------------------------------ Revisión anticipada ------------------------------------
select lives_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1')$$,
  'Bruno revisa a Ana (Todo OK) en plena semana');
select tests.reset();
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a1'), 20,
  'se acreditan sus 20 puntos (2 veces × 10)');
select is((select current_weeks::int from public.member_streaks where member_id = '22222222-0000-0000-0000-0000000000a1'), 1, 'y la racha pasa a 1');
select is((select status::text from public.weeks where id = '44444444-0000-0000-0000-0000000000a1'), 'open', 'la semana sigue abierta para los demás');
select is((select reviewed_by from public.week_reviews where member_id = '22222222-0000-0000-0000-0000000000a1' and week_id = '44444444-0000-0000-0000-0000000000a1'),
  '22222222-0000-0000-0000-0000000000a2'::uuid, 'queda registrado quién revisó');
select is((select status::text from public.task_swaps where from_assignment_id = '55555555-0000-0000-0000-0000000000a2'), 'cancelled',
  'el intercambio pendiente de sus tareas se cancela');

select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1')$$, '55000', null,
  'repetir la revisión da error (no se reabre)');
select tests.reset();
select is((select count(*)::int from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000a1'), 1, 'y no se acredita dos veces');

-- ------------------------------------ La persona revisada queda cerrada ------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
select is(tests.rows_affected($$update public.week_assignments set self_done_count = 1 where id = '55555555-0000-0000-0000-0000000000a1'$$), 0::bigint,
  'ya no puede marcar tareas');
select throws_ok($$select public.take_free_task('33333333-0000-0000-0000-0000000000f1', 1)$$, '55000', null, 'ni tomar una libre');
select throws_ok($$select public.set_availability('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1', 'away')$$, '55000', null,
  'ni ponerse ausente');
select throws_ok($$select public.set_availability('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1', null)$$, '55000', null,
  'ni volver a normal (tampoco siendo administradora)');
select tests.login('a0000000-0000-0000-0000-000000000003');
select throws_ok($$select public.propose_swap('55555555-0000-0000-0000-0000000000a3', '55555555-0000-0000-0000-0000000000a1')$$, '55000', null,
  'nadie le propone un intercambio');

-- Los demás siguen igual: Bruno marca y toma libres.
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(tests.rows_affected($$update public.week_assignments set self_done_count = 1 where id = '55555555-0000-0000-0000-0000000000a2'$$), 1::bigint,
  'Bruno, que no fue revisado, sigue marcando tareas');
select lives_ok($$select public.take_free_task('33333333-0000-0000-0000-0000000000f1', 1)$$, 'y tomando libres');

-- ------------------------------------ Redistribución: no le llegan tareas a quien ya cerró ------------------------------------
select lives_ok($$select public.set_availability('22222222-0000-0000-0000-0000000000a2', '44444444-0000-0000-0000-0000000000a1', 'away')$$,
  'Bruno se pone ausente y se reparten sus tareas');
select tests.reset();
select is((select sum(quota)::int from public.week_assignments where week_id = '44444444-0000-0000-0000-0000000000a1' and member_id = '22222222-0000-0000-0000-0000000000a1'), 2,
  'a Ana (ya revisada) no se le suma ninguna');
select is((select sum(quota)::int from public.week_assignments where week_id = '44444444-0000-0000-0000-0000000000a1' and member_id = '22222222-0000-0000-0000-0000000000a3'), 4,
  'las 3 tareas de Bruno pasan a Carla (1 propia + 3)');

-- ------------------------------------ Avisos ------------------------------------
select is((select count(*)::int from public.notifications_outbox where kind = 'review_pending'), 0, 'una revisión anticipada no avisa "hay una semana para revisar"');
select is((select count(*)::int from public.notifications_outbox where kind = 'points_credited' and user_id = 'a0000000-0000-0000-0000-000000000001'), 1,
  'a Ana sí se le avisa que se acreditaron sus puntos');
select is(public.queue_midweek_reminders(((:'mon'::date + 3) || ' 23:00:00+00')::timestamptz), 1,
  'el recordatorio de mitad de semana no insiste con quien ya fue revisado (solo Carla)');

-- ------------------------------------ Cierre de la semana ------------------------------------
select public.close_due_weeks((((select start_date from public.weeks where id = '44444444-0000-0000-0000-0000000000a1') + 6) || ' 15:00:00+00')::timestamptz);
select is((select status::text from public.weeks where id = '44444444-0000-0000-0000-0000000000a1'), 'in_review', 'el domingo la semana pasa a revisión');
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000a1'), 20, 'sin recalcular a Ana');
select is((select count(*)::int from public.week_reviews where week_id = '44444444-0000-0000-0000-0000000000a1' and status = 'pending'), 2,
  'y quedan pendientes solo Bruno y Carla');

-- ========================= Escenario 2: todos revisados antes (la semana no se traba) =========================
select tests.make_user('a0000000-0000-0000-0000-000000000005', 'eli@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000006', 'fer@test.dev');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000005', 'Eli', 'admin'),
  ('22222222-0000-0000-0000-0000000000b2', '11111111-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000006', 'Fer', 'adult');
insert into public.member_validators values
  ('22222222-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b2'),
  ('22222222-0000-0000-0000-0000000000b2', '22222222-0000-0000-0000-0000000000b1');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity) values
  ('33333333-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', 'Tx', 10, 'assigned', 1);
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', :'mon'::date - 7, :'mon'::date - 1);
insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot) values
  ('44444444-0000-0000-0000-0000000000b1', '33333333-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1', 'assigned', 1, 10),
  ('44444444-0000-0000-0000-0000000000b1', '33333333-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b2', 'assigned', 1, 10);
select tests.login('a0000000-0000-0000-0000-000000000006');
select public.review_member_now('22222222-0000-0000-0000-0000000000b1', '44444444-0000-0000-0000-0000000000b1');
select tests.login('a0000000-0000-0000-0000-000000000005');
select public.review_member_now('22222222-0000-0000-0000-0000000000b2', '44444444-0000-0000-0000-0000000000b1');
select tests.reset();
select is((select status::text from public.weeks where id = '44444444-0000-0000-0000-0000000000b1'), 'open',
  'aunque se revise a todos antes, la semana sigue abierta hasta su día');
select public.close_due_weeks((((select start_date from public.weeks where id = '44444444-0000-0000-0000-0000000000b1') + 6) || ' 15:00:00+00')::timestamptz);
select is((select status::text || '/' || closed_reason::text from public.weeks where id = '44444444-0000-0000-0000-0000000000b1'), 'closed/review',
  'el domingo se cierra sola (no queda trabada en revisión)');

-- ========================= Escenario 3: una semana anterior sin revisar va primero =========================
select tests.make_user('a0000000-0000-0000-0000-000000000007', 'gus@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000008', 'hela@test.dev');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-000000000007', 'Gus', 'admin'),
  ('22222222-0000-0000-0000-0000000000c2', '11111111-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-000000000008', 'Hela', 'adult');
insert into public.member_validators values ('22222222-0000-0000-0000-0000000000c2', '22222222-0000-0000-0000-0000000000c1');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity) values
  ('33333333-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-00000000000c', 'Ty', 10, 'assigned', 1);
insert into public.weeks (id, household_id, start_date, end_date, status) values
  ('44444444-0000-0000-0000-0000000000c0', '11111111-0000-0000-0000-00000000000c', :'mon'::date - 21, :'mon'::date - 15, 'in_review'),
  ('44444444-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-00000000000c', :'mon'::date - 14, :'mon'::date - 8, 'open');
insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot) values
  ('44444444-0000-0000-0000-0000000000c0', '33333333-0000-0000-0000-0000000000c1', '22222222-0000-0000-0000-0000000000c2', 'assigned', 1, 10),
  ('44444444-0000-0000-0000-0000000000c1', '33333333-0000-0000-0000-0000000000c1', '22222222-0000-0000-0000-0000000000c2', 'assigned', 1, 10);
insert into public.week_reviews (week_id, member_id) values ('44444444-0000-0000-0000-0000000000c0', '22222222-0000-0000-0000-0000000000c2');
select tests.login('a0000000-0000-0000-0000-000000000007');
select throws_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000c2', '44444444-0000-0000-0000-0000000000c1')$$, '55000', null,
  'si quedó una semana anterior sin revisar, primero va esa (la racha no se calcula en desorden)');
select lives_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000c2', '44444444-0000-0000-0000-0000000000c0')$$, 'revisar la anterior sí se puede');
select lives_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000c2', '44444444-0000-0000-0000-0000000000c1')$$, 'y después la actual');
select tests.reset();

-- ------------------------------------ Permisos ------------------------------------
select ok(has_function_privilege('authenticated', 'public.review_member_now(uuid, uuid, jsonb)', 'execute'), 'authenticated puede revisar');
select ok(not has_function_privilege('authenticated', 'public.finalize_review(uuid, uuid, jsonb, public.review_status, boolean)', 'execute'),
  'pero no llamar al cálculo interno');

select * from finish();
rollback;
