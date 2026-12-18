-- Migración 24: tareas diarias y opcionales, recompensas que se desbloquean y límites por período.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- "Hoy" en la zona del hogar y una semana que empezó hace 2 días (hoy es el día 3: no depende del día en que corra).
select (now() at time zone 'America/Argentina/Buenos_Aires')::date as today \gset

-- ========================= Motor: las opcionales no restan ni cortan la racha =========================
select is(
  (public.compute_member_week(
    '[{"id":"a","points":10,"quota":2,"completed":2,"half":0,"priority":false},
      {"id":"b","points":8,"quota":1,"completed":0,"half":0,"priority":false,"optional":true}]'::jsonb,
    50, true, 50, 100, null, 0, '[]'::jsonb) ->> 'penalty_total')::int, 0,
  'una opcional sin hacer no resta');
select is(
  (public.compute_member_week(
    '[{"id":"a","points":10,"quota":2,"completed":2,"half":0,"priority":false},
      {"id":"b","points":8,"quota":1,"completed":0,"half":0,"priority":false,"optional":true}]'::jsonb,
    50, true, 50, 100, null, 0, '[]'::jsonb) ->> 'perfect')::boolean, true,
  'y no corta la racha');
select is(
  (public.compute_member_week(
    '[{"id":"a","points":10,"quota":2,"completed":2,"half":0,"priority":false},
      {"id":"b","points":8,"quota":1,"completed":1,"half":0,"priority":false,"optional":true}]'::jsonb,
    50, true, 50, 100, null, 0, '[]'::jsonb) ->> 'gain_total')::int, 28,
  'si se hace, suma normal');
select is(
  (public.compute_member_week(
    '[{"id":"b","points":8,"quota":1,"completed":1,"half":0,"priority":false,"optional":true}]'::jsonb,
    50, true, 50, 100, null, 0, '[]'::jsonb) ->> 'paused')::boolean, true,
  'quien solo tiene opcionales no acumula racha');
select is(
  (public.compute_member_week(
    '[{"id":"a","points":10,"quota":2,"completed":1,"half":0,"priority":false}]'::jsonb,
    50, true, 50, 100, null, 0, '[]'::jsonb) ->> 'penalty_total')::int, 5,
  'una obligatoria incompleta sigue restando (50 % de 10)');

-- ========================= Revisión anticipada con una opcional que nadie hizo =========================
select tests.make_user('c0000000-0000-0000-0000-000000000001', 'a1@test.dev');
select tests.make_user('c0000000-0000-0000-0000-000000000002', 'a2@test.dev');
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-0000000000a1', 'Hogar A', 'couple');
insert into public.household_rules (household_id) values ('11111111-0000-0000-0000-0000000000a1');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-000000000001', 'Ana', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-000000000002', 'Beto', 'adult');
insert into public.member_validators values ('22222222-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity, cadence, is_optional) values
  ('33333333-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-0000000000a1', 'Cama', 2, 'assigned', 7, 'daily', false),
  ('33333333-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-0000000000a1', 'Trapo', 10, 'assigned', 2, 'weekly', false),
  ('33333333-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-0000000000a1', 'Placard', 8, 'assigned', 1, 'weekly', true);
select throws_ok($$insert into public.tasks (household_id, name, points_per_time, kind, is_optional) values ('11111111-0000-0000-0000-0000000000a1', 'Libre opcional', 1, 'free', true)$$,
  '23514', null, 'una tarea libre no se marca como opcional (ya lo es)');
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-0000000000a1', :'today'::date - 2, :'today'::date + 4);
insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, self_done_count) values
  ('44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a1', 'assigned', 7, 2, 7),
  ('44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000a1', 'assigned', 2, 10, 2),
  ('44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a3', '22222222-0000-0000-0000-0000000000a1', 'assigned', 1, 8, 0);
select is((select optional_snapshot from public.week_assignments where task_id = '33333333-0000-0000-0000-0000000000a3'), true,
  'la asignación copia que la tarea es opcional');
select is((select cadence_snapshot from public.week_assignments where task_id = '33333333-0000-0000-0000-0000000000a1'), 'daily',
  'y que la tarea es diaria');
select tests.login('c0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.review_member_now('22222222-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1')$$, 'Beto aprueba "Todo OK"');
select tests.reset();
select is((select sum(applied_amount)::int from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000a1' and kind = 'task'), 34,
  'Todo OK paga 34 puntos: la opcional que nadie marcó no suma');
select is((select count(*)::int from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000a1' and kind = 'penalty'), 0, 'ni resta');
select is((select current_weeks::int from public.member_streaks where member_id = '22222222-0000-0000-0000-0000000000a1'), 1, 'y la racha avanza');

-- ========================= Cierre automático: solo cuenta lo marcado de las opcionales =========================
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-0000000000c1', 'Hogar C', 'couple');
insert into public.household_rules (household_id) values ('11111111-0000-0000-0000-0000000000c1');
select tests.make_user('c0000000-0000-0000-0000-000000000003', 'c1@test.dev');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-0000000000c1', 'c0000000-0000-0000-0000-000000000003', 'Cris', 'admin');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity, is_optional) values
  ('33333333-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-0000000000c1', 'Normal', 10, 'assigned', 1, false),
  ('33333333-0000-0000-0000-0000000000c2', '11111111-0000-0000-0000-0000000000c1', 'Opc sin hacer', 8, 'assigned', 1, true),
  ('33333333-0000-0000-0000-0000000000c3', '11111111-0000-0000-0000-0000000000c1', 'Opc hecha', 6, 'assigned', 1, true);
insert into public.weeks (id, household_id, start_date, end_date, status) values
  ('44444444-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-0000000000c1', :'today'::date - 20, :'today'::date - 14, 'in_review');
insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, self_done_count) values
  ('44444444-0000-0000-0000-0000000000c1', '33333333-0000-0000-0000-0000000000c1', '22222222-0000-0000-0000-0000000000c1', 'assigned', 1, 10, 1),
  ('44444444-0000-0000-0000-0000000000c1', '33333333-0000-0000-0000-0000000000c2', '22222222-0000-0000-0000-0000000000c1', 'assigned', 1, 8, 0),
  ('44444444-0000-0000-0000-0000000000c1', '33333333-0000-0000-0000-0000000000c3', '22222222-0000-0000-0000-0000000000c1', 'assigned', 1, 6, 1);
insert into public.week_reviews (id, week_id, member_id) values
  ('55555555-0000-0000-0000-0000000000c1', '44444444-0000-0000-0000-0000000000c1', '22222222-0000-0000-0000-0000000000c1');
select public.finalize_review('55555555-0000-0000-0000-0000000000c1', '22222222-0000-0000-0000-0000000000c1', '[]'::jsonb, 'auto_closed');
select is((select sum(applied_amount)::int from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000c1' and kind = 'task'), 16,
  'cierre automático: 10 de la obligatoria + 6 de la opcional que sí marcó (0 de la que no)');

-- ========================= Desbloqueo =========================
select tests.make_user('c0000000-0000-0000-0000-000000000005', 'b1@test.dev');
select tests.make_user('c0000000-0000-0000-0000-000000000006', 'b2@test.dev');
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-0000000000b1', 'Hogar B', 'couple');
insert into public.household_rules (household_id) values ('11111111-0000-0000-0000-0000000000b1');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-000000000005', 'Eli', 'admin'),
  ('22222222-0000-0000-0000-0000000000b2', '11111111-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-000000000006', 'Fer', 'adult');
insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity, cadence, is_optional) values
  ('33333333-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-0000000000b1', 'Cama', 2, 'assigned', 7, 'daily', false),
  ('33333333-0000-0000-0000-0000000000b2', '11111111-0000-0000-0000-0000000000b1', 'Trapo', 10, 'assigned', 2, 'weekly', false),
  ('33333333-0000-0000-0000-0000000000b3', '11111111-0000-0000-0000-0000000000b1', 'Otra', 5, 'assigned', 1, 'weekly', false),
  ('33333333-0000-0000-0000-0000000000b4', '11111111-0000-0000-0000-0000000000b1', 'Opc', 5, 'assigned', 1, 'weekly', true);
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-0000000000b1', :'today'::date - 2, :'today'::date + 4);
insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, self_done_count) values
  ('44444444-0000-0000-0000-0000000000b1', '33333333-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1', 'assigned', 7, 2, 2),
  ('44444444-0000-0000-0000-0000000000b1', '33333333-0000-0000-0000-0000000000b2', '22222222-0000-0000-0000-0000000000b1', 'assigned', 2, 10, 0),
  ('44444444-0000-0000-0000-0000000000b1', '33333333-0000-0000-0000-0000000000b3', '22222222-0000-0000-0000-0000000000b2', 'assigned', 1, 5, 0),
  ('44444444-0000-0000-0000-0000000000b1', '33333333-0000-0000-0000-0000000000b4', '22222222-0000-0000-0000-0000000000b1', 'assigned', 1, 5, 0);
insert into public.rewards (id, household_id, name, cost, unlock_requires, unlock_scope, limit_period) values
  ('66666666-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-0000000000b1', 'Play', 10, 'daily', 'me', 'day'),
  ('66666666-0000-0000-0000-0000000000b2', '11111111-0000-0000-0000-0000000000b1', 'Cine', 10, 'weekly', 'all', 'week'),
  ('66666666-0000-0000-0000-0000000000b3', '11111111-0000-0000-0000-0000000000b1', 'Cena', 10, 'none', 'me', 'month'),
  ('66666666-0000-0000-0000-0000000000b4', '11111111-0000-0000-0000-0000000000b1', 'Libre', 10, 'none', 'me', null);
select public.apply_ledger_entry('11111111-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1', null, 'adjustment', 500, null, 'seed-b1');
select public.apply_ledger_entry('11111111-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b2', null, 'adjustment', 500, null, 'seed-b2');

create function pg_temp.lock_of(p_reward text, p_member text) returns text language sql as $f$
  select coalesce(reason, 'ok') from public.reward_availability(p_member::uuid) where reward_id = p_reward::uuid
$f$;

select tests.login('c0000000-0000-0000-0000-000000000005');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1'), 'tasks_today',
  'el día 3 le faltan tareas de hoy (lleva 2 camas de 3)');
select is((select missing from public.reward_availability('22222222-0000-0000-0000-0000000000b1') where reward_id = '66666666-0000-0000-0000-0000000000b1'), 1,
  'y avisa cuántas faltan');
select throws_ok($$select public.request_voucher('66666666-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1')$$, '55000',
  'Todavía faltan tareas de hoy', 'pedir una recompensa bloqueada se rechaza en el servidor');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b4', '22222222-0000-0000-0000-0000000000b1'), 'ok', 'sin condición, se puede pedir');

select tests.reset();
update public.week_assignments set self_done_count = 3 where task_id = '33333333-0000-0000-0000-0000000000b1';
select tests.login('c0000000-0000-0000-0000-000000000005');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1'), 'ok',
  'con 3 camas el día 3 queda al día (las semanales no cuentan para las diarias)');
select lives_ok($$select public.request_voucher('66666666-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1')$$, 'y se puede pedir');
select throws_ok($$select public.request_voucher('66666666-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1')$$, '55000',
  'Ya se usó hoy', 'pero solo una vez por día');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b1', '22222222-0000-0000-0000-0000000000b1'), 'limit_day', 'la app lo ve como límite del día');

-- Semanal "de los dos"
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b2', '22222222-0000-0000-0000-0000000000b1'), 'tasks_week', 'la semanal pide la semana completa');
select tests.reset();
update public.week_assignments set self_done_count = 7 where task_id = '33333333-0000-0000-0000-0000000000b1';
update public.week_assignments set self_done_count = 2 where task_id = '33333333-0000-0000-0000-0000000000b2';
select tests.login('c0000000-0000-0000-0000-000000000005');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b2', '22222222-0000-0000-0000-0000000000b1'), 'others',
  'Eli terminó pero falta Fer (y la opcional sin hacer no cuenta)');
select is((select who from public.reward_availability('22222222-0000-0000-0000-0000000000b1') where reward_id = '66666666-0000-0000-0000-0000000000b2'), 'Fer',
  'dice quién falta');
select tests.reset();
insert into public.member_week_modes (member_id, week_id, mode) values
  ('22222222-0000-0000-0000-0000000000b2', '44444444-0000-0000-0000-0000000000b1', 'away');
select tests.login('c0000000-0000-0000-0000-000000000005');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b2', '22222222-0000-0000-0000-0000000000b1'), 'ok',
  'quien está ausente no tiene obligaciones y no traba a los demás');
select tests.reset();
delete from public.member_week_modes;
update public.week_assignments set self_done_count = 1 where task_id = '33333333-0000-0000-0000-0000000000b3';
select tests.login('c0000000-0000-0000-0000-000000000005');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b2', '22222222-0000-0000-0000-0000000000b1'), 'ok', 'cuando los dos están al día se desbloquea');
select lives_ok($$select public.request_voucher('66666666-0000-0000-0000-0000000000b2', '22222222-0000-0000-0000-0000000000b1')$$, 'Eli la pide');
select tests.login('c0000000-0000-0000-0000-000000000006');
select throws_ok($$select public.request_voucher('66666666-0000-0000-0000-0000000000b2', '22222222-0000-0000-0000-0000000000b2')$$, '55000',
  'Ya se usó esta semana', 'Fer no puede pedir la misma de a dos en la semana (el límite es del hogar)');

-- Límite mensual
select tests.login('c0000000-0000-0000-0000-000000000005');
select lives_ok($$select public.request_voucher('66666666-0000-0000-0000-0000000000b3', '22222222-0000-0000-0000-0000000000b1')$$, 'una recompensa mensual se pide');
select throws_ok($$select public.request_voucher('66666666-0000-0000-0000-0000000000b3', '22222222-0000-0000-0000-0000000000b1')$$, '55000',
  'Ya se usó este mes', 'y no una segunda vez en el mes');

-- Privacidad: solo se consulta por uno mismo (o por un perfil que uno maneja)
select tests.login('c0000000-0000-0000-0000-000000000006');
select throws_ok($$select * from public.reward_availability('22222222-0000-0000-0000-0000000000b1')$$, '42501', null,
  'no se puede consultar la disponibilidad de otra persona');

-- Modos del hogar
select tests.reset();
update public.household_rules set unlock_mode = 'reviewed' where household_id = '11111111-0000-0000-0000-0000000000b1';
update public.week_assignments set self_done_count = 0 where task_id = '33333333-0000-0000-0000-0000000000b1';
select tests.login('c0000000-0000-0000-0000-000000000005');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b4', '22222222-0000-0000-0000-0000000000b1'), 'ok', 'sin condición no depende del modo');
select tests.reset();
insert into public.rewards (id, household_id, name, cost, unlock_requires, unlock_scope) values
  ('66666666-0000-0000-0000-0000000000b5', '11111111-0000-0000-0000-0000000000b1', 'Solo revisado', 10, 'weekly', 'me');
select tests.login('c0000000-0000-0000-0000-000000000005');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b5', '22222222-0000-0000-0000-0000000000b1'), 'reviewed',
  'en modo "solo lo revisado" marcar no alcanza');
select tests.reset();
update public.household_rules set unlock_mode = 'off' where household_id = '11111111-0000-0000-0000-0000000000b1';
select tests.login('c0000000-0000-0000-0000-000000000005');
select is(pg_temp.lock_of('66666666-0000-0000-0000-0000000000b5', '22222222-0000-0000-0000-0000000000b1'), 'ok', 'con "sin desbloqueos" siempre se puede');
select tests.reset();

-- ========================= Catálogo sugerido =========================
select tests.make_user('c0000000-0000-0000-0000-000000000009', 'd1@test.dev');
select tests.login('c0000000-0000-0000-0000-000000000009');
select public.create_household('Hogar D', 'couple');
select tests.reset();
select is((select cadence from public.tasks where name = 'Hacer la cama' and household_id = (select id from public.households where name = 'Hogar D')), 'daily',
  'hacer la cama viene como diaria');
select is((select count(*)::int from public.tasks where is_optional and household_id = (select id from public.households where name = 'Hogar D')), 2,
  'vienen 2 tareas opcionales sugeridas');
select is((select unlock_scope || '/' || limit_period from public.rewards where name = 'Salida al cine' and household_id = (select id from public.households where name = 'Hogar D')),
  'all/week', 'salida al cine: de a dos, una por semana');
select is((select limit_period from public.rewards where name = 'Salida a comer' and household_id = (select id from public.households where name = 'Hogar D')), 'month',
  'salida a comer: una por mes');

-- ========================= Permisos =========================
select ok(has_function_privilege('authenticated', 'public.reward_availability(uuid)', 'execute'), 'authenticated consulta la disponibilidad');
select ok(not has_function_privilege('authenticated', 'public._obligation_gap(uuid, text)', 'execute'), 'pero no los cálculos internos');
select ok(not has_function_privilege('anon', 'public.reward_availability(uuid)', 'execute'), 'anon tampoco');

select * from finish();
rollback;
