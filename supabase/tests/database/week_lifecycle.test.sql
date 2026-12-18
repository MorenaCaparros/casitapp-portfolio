-- Migración 7: generate_week, take_free_task, intercambios, modos y cierre automático.
begin;
create extension if not exists pgtap with schema extensions;
select plan(55);

-- Fixtures ----------------------------------------------------------------------------------------------
select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin A
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto A
select tests.make_user('b0000000-0000-0000-0000-000000000001', 'carol@test.dev'); -- admin B (sin tareas)

insert into public.households (id, name, template) values
  ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens'),
  ('11111111-0000-0000-0000-00000000000b', 'Hogar B', 'couple');
insert into public.household_rules (household_id) values
  ('11111111-0000-0000-0000-00000000000a'), ('11111111-0000-0000-0000-00000000000b');
insert into public.streak_bonus_tiers (household_id, weeks, bonus_pct) values
  ('11111111-0000-0000-0000-00000000000a', 1, 0), ('11111111-0000-0000-0000-00000000000a', 2, 10);
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', null, 'Tina', 'teen'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Kid', 'child'),
  ('22222222-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000001', 'Carol', 'admin');

insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity, rotation_enabled, default_member_id) values
  ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-00000000000a', 'Rotativa', 10, 'assigned', 1, true, null),
  ('33333333-0000-0000-0000-000000000002', '11111111-0000-0000-0000-00000000000a', 'Fija de Bob', 10, 'assigned', 7, false, '22222222-0000-0000-0000-0000000000a2'),
  ('33333333-0000-0000-0000-000000000003', '11111111-0000-0000-0000-00000000000a', 'Compartida', 10, 'shared', 5, false, null),
  ('33333333-0000-0000-0000-000000000004', '11111111-0000-0000-0000-00000000000a', 'Compartida con cupo', 10, 'shared', 6, false, null);
insert into public.tasks (id, household_id, name, points_per_time, kind) values
  ('33333333-0000-0000-0000-000000000005', '11111111-0000-0000-0000-00000000000a', 'Libre', 8, 'free');
insert into public.task_participants (task_id, member_id, quota_override) values
  ('33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a1', null),
  ('33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a2', null),
  ('33333333-0000-0000-0000-000000000004', '22222222-0000-0000-0000-0000000000a1', 2),
  ('33333333-0000-0000-0000-000000000004', '22222222-0000-0000-0000-0000000000a2', null),
  ('33333333-0000-0000-0000-000000000004', '22222222-0000-0000-0000-0000000000a4', null);

-- Generar la semana -------------------------------------------------------------------------------------------
select tests.anon();
select throws_ok($$select public.generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-16')$$, '42501', null, 'anon no genera semanas');
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-16')$$, '42501', null, 'un adulto no genera semanas');
select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-17')$$, '22023', null, 'la semana tiene que empezar en lunes');
select lives_ok($$select public.generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-16')$$, 'el admin genera la semana');
select tests.reset();
select is((select count(*)::int from public.week_assignments a join public.weeks w on w.id = a.week_id where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16'), 9,
  '9 asignaciones: 1 rotativa + 1 fija + 4 de la compartida + 3 de la compartida con cupo');
select is((select sum(quota)::int from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' and a.task_id = '33333333-0000-0000-0000-000000000003'), 5, 'compartida: los 5 cupos se reparten completos');
select is((select max(quota)::int from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' and a.task_id = '33333333-0000-0000-0000-000000000003'), 2, 'compartida: el sobrante va a una sola persona');
select is((select a.quota::int from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' and a.task_id = '33333333-0000-0000-0000-000000000004' and a.member_id = '22222222-0000-0000-0000-0000000000a1'), 2,
  'quota_override respetado (Alice 2)');
select is((select string_agg(a.quota::text, ',' order by a.member_id) from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' and a.task_id = '33333333-0000-0000-0000-000000000004' and a.member_id <> '22222222-0000-0000-0000-0000000000a1'), '2,2',
  'el resto de la compartida con cupo se reparte en partes iguales');
select is((select a.member_id from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' and a.task_id = '33333333-0000-0000-0000-000000000002'), '22222222-0000-0000-0000-0000000000a2'::uuid,
  'tarea fija: la hace su responsable por defecto');
select is((select points_snapshot::int from public.week_assignments a join public.weeks w on w.id = a.week_id
  where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' and a.task_id = '33333333-0000-0000-0000-000000000002'), 10, 'se guarda el snapshot de puntos');

select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-16')$$, 'generar dos veces no falla');
select tests.reset();
select is((select count(*)::int from public.week_assignments a join public.weeks w on w.id = a.week_id where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16'), 9,
  'generar dos veces no duplica asignaciones');
select is((select count(*)::int from public.weeks where household_id = '11111111-0000-0000-0000-00000000000a' and start_date = '2026-11-16'), 1,
  'generar dos veces no duplica la semana');

select tests.login('a0000000-0000-0000-0000-000000000001');
select public.generate_week('11111111-0000-0000-0000-00000000000a', '2026-11-23');
select tests.reset();
select isnt(
  (select a.member_id from public.week_assignments a join public.weeks w on w.id = a.week_id
    where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-16' and a.task_id = '33333333-0000-0000-0000-000000000001'),
  (select a.member_id from public.week_assignments a join public.weeks w on w.id = a.week_id
    where w.household_id = '11111111-0000-0000-0000-00000000000a' and w.start_date = '2026-11-23' and a.task_id = '33333333-0000-0000-0000-000000000001'),
  'la tarea rotativa cambia de dueño la semana siguiente');

-- Tareas libres ----------------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000005', 2, '22222222-0000-0000-0000-0000000000a4')$$, 'un adulto toma una libre por un niño');
select lives_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000005', 1, '22222222-0000-0000-0000-0000000000a4')$$, 'tomarla otra vez suma');
select tests.reset();
select is((select quota::int || '/' || completed_times::int from public.week_assignments where source = 'free_taken' and member_id = '22222222-0000-0000-0000-0000000000a4'), '3/3',
  'las libres tomadas suman cuota y quedan Todo OK');
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000005', 1, '22222222-0000-0000-0000-0000000000a3')$$, '42501', null,
  'no se puede tomar por un adolescente sin cuenta');
select throws_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000003', 1)$$, '22023', null, 'solo se toman tareas libres');
select throws_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000005', 0)$$, '22023', null, 'cantidad inválida');
select tests.login('b0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.take_free_task('33333333-0000-0000-0000-000000000005', 1)$$, '42501', null, 'otro hogar no toma tareas');

-- Modos ocupado / ausente ------------------------------------------------------------------------------------------------------
select tests.reset();
select id as w1 from public.weeks where household_id = '11111111-0000-0000-0000-00000000000a' and start_date = '2026-11-16' \gset
select id as w2 from public.weeks where household_id = '11111111-0000-0000-0000-00000000000a' and start_date = '2026-11-23' \gset

select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok(format($$select public.set_availability('22222222-0000-0000-0000-0000000000a1', %L, 'away')$$, :'w1'), '42501', null, 'bob no cambia el modo de Alice');
select throws_ok(format($$select public.set_availability('22222222-0000-0000-0000-0000000000a3', %L, 'busy')$$, :'w1'), '42501', null, 'nadie fija el modo de un adolescente sin cuenta');
select lives_ok(format($$select public.set_availability('22222222-0000-0000-0000-0000000000a4', %L, 'busy')$$, :'w1'), 'un adulto pone en ocupado a un niño');
select lives_ok(format($$select public.set_availability('22222222-0000-0000-0000-0000000000a2', %L, 'away')$$, :'w1'), 'bob se pone ausente');
select tests.reset();
select is((select count(*)::int from public.week_assignments where week_id = :'w1' and member_id = '22222222-0000-0000-0000-0000000000a2' and source <> 'free_taken'),
  0, 'ausente: ya no le quedan tareas ni cupos');
select is((select sum(quota)::int from public.week_assignments where week_id = :'w1' and task_id = '33333333-0000-0000-0000-000000000002'), 7,
  'ausente: su tarea fija (7 veces) se repartió entre los demás');
select is((select sum(quota)::int from public.week_assignments where week_id = :'w1' and task_id = '33333333-0000-0000-0000-000000000003'), 5,
  'ausente: los cupos de la compartida se conservan');
select is((select sum(quota)::int from public.week_assignments where week_id = :'w1' and task_id = '33333333-0000-0000-0000-000000000004'), 6,
  'ausente: la compartida con cupo se conserva');

select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.set_availability('22222222-0000-0000-0000-0000000000a2', %L, null)$$, :'w1'), 'el admin desactiva el modo de otro');
select tests.reset();
select is((select count(*)::int from public.member_week_modes where member_id = '22222222-0000-0000-0000-0000000000a2'), 0, 'el modo quedó desactivado');

update public.household_rules set max_busy_weeks_per_month = 1 where household_id = '11111111-0000-0000-0000-00000000000a';
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok(format($$select public.set_availability('22222222-0000-0000-0000-0000000000a1', %L, 'busy')$$, :'w1'), 'primera semana ocupada del mes');
select throws_ok(format($$select public.set_availability('22222222-0000-0000-0000-0000000000a1', %L, 'busy')$$, :'w2'), '23514', null,
  'segunda semana ocupada del mes: supera el máximo');

-- Intercambios -------------------------------------------------------------------------------------------------------------------------
select tests.reset();
insert into public.weeks (id, household_id, start_date, end_date) values
  ('44444444-0000-0000-0000-0000000000f1', '11111111-0000-0000-0000-00000000000a', '2026-12-07', '2026-12-13');
insert into public.week_assignments (id, week_id, task_id, member_id, source, quota, points_snapshot) values
  ('55555555-0000-0000-0000-0000000000f1', '44444444-0000-0000-0000-0000000000f1', '33333333-0000-0000-0000-000000000002', '22222222-0000-0000-0000-0000000000a1', 'assigned', 1, 10),
  ('55555555-0000-0000-0000-0000000000f2', '44444444-0000-0000-0000-0000000000f1', '33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-0000000000a4', 'assigned', 1, 10),
  ('55555555-0000-0000-0000-0000000000f3', '44444444-0000-0000-0000-0000000000f1', '33333333-0000-0000-0000-000000000003', '22222222-0000-0000-0000-0000000000a2', 'assigned', 1, 10);

select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.propose_swap('55555555-0000-0000-0000-0000000000f1', '55555555-0000-0000-0000-0000000000f2')$$, '42501', null,
  'bob no propone intercambios con tareas de Alice');
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.propose_swap('55555555-0000-0000-0000-0000000000f1', '55555555-0000-0000-0000-0000000000f2')$$, 'alice propone un intercambio al niño');
select lives_ok($$select public.propose_swap('55555555-0000-0000-0000-0000000000f1', '55555555-0000-0000-0000-0000000000f3')$$, 'alice propone otro a bob');
select tests.reset();
select id as swap_kid from public.task_swaps where to_assignment_id = '55555555-0000-0000-0000-0000000000f2' \gset
select id as swap_bob from public.task_swaps where to_assignment_id = '55555555-0000-0000-0000-0000000000f3' \gset
select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.respond_swap(%L, true)$$, :'swap_bob'), '42501', null, 'alice no responde por bob');
select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok(format($$select public.respond_swap(%L, true)$$, :'swap_kid'), 'un adulto acepta por el niño');
select tests.reset();
select is((select member_id from public.week_assignments where id = '55555555-0000-0000-0000-0000000000f1'), '22222222-0000-0000-0000-0000000000a4'::uuid,
  'al aceptar se intercambian los dueños');
select is((select status::text from public.task_swaps where id = :'swap_bob'), 'cancelled', 'los otros intercambios pendientes de esas tareas se cancelan');

-- Cierre automático ----------------------------------------------------------------------------------------------------------------------
select is((select count(*)::int from cron.job where jobname = 'close_due_weeks'), 1, 'pg_cron tiene el job programado');
select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.close_due_weeks()$$, '42501', null, 'close_due_weeks no es API pública');
select tests.reset();

select public.close_due_weeks('2026-11-21 12:00:00+00');
select is((select status::text from public.weeks where id = :'w1'), 'open', 'antes del día de revisión la semana sigue abierta');
select is((select count(*)::int from public.weeks where household_id = '11111111-0000-0000-0000-00000000000b' and start_date = '2026-11-16'), 1,
  'el cron genera la semana actual de un hogar sin semanas');

select public.close_due_weeks('2026-11-22 12:00:00+00');
select is((select status::text from public.weeks where id = :'w1'), 'in_review', 'el día de revisión la semana pasa a revisión');
select is((select count(*)::int from public.week_reviews where week_id = :'w1'),
  (select count(distinct member_id)::int from public.week_assignments where week_id = :'w1' and quota > 0), 'una revisión por cada persona con tareas');
select is((select status::text from public.weeks where household_id = '11111111-0000-0000-0000-00000000000b' and start_date = '2026-11-16'), 'closed',
  'una semana sin nada que revisar se cierra sola');

select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.set_availability('22222222-0000-0000-0000-0000000000a1', %L, 'away')$$, :'w1'), '55000', null, 'no se cambia el modo de una semana en revisión');
select tests.reset();

select public.close_due_weeks('2026-11-24 12:00:00+00');
select is((select status::text || '/' || closed_reason::text from public.weeks where id = :'w1'), 'closed/auto', 'vencido el plazo, cierra como Todo OK');
select is((select count(*)::int from public.week_reviews where week_id = :'w1' and status = 'auto_closed'),
  (select count(*)::int from public.week_reviews where week_id = :'w1'), 'todas las revisiones quedan auto_closed');
select ok((select count(*) from public.point_ledger where week_id = :'w1' and kind = 'task') > 0, 'se acreditaron los puntos de la semana');

select count(*)::int as ledger_before, coalesce(sum(applied_amount), 0)::int as points_before from public.point_ledger where week_id = :'w1' \gset
select lives_ok($$select public.close_due_weeks('2026-11-24 12:00:00+00')$$, 'correr el cierre otra vez no falla');
select is((select count(*)::int from public.point_ledger where week_id = :'w1'), :ledger_before, 'cierre repetido: el ledger no cambia');
select is((select coalesce(sum(applied_amount), 0)::int from public.point_ledger where week_id = :'w1'), :points_before, 'cierre repetido: no se acredita dos veces');

select * from finish();
rollback;
