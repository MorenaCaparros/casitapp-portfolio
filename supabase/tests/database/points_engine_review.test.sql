-- Migración 6: confirm_review, ledger idempotente, saldo mínimo 0, rachas y cierre de la semana.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

-- Fixtures ----------------------------------------------------------------------------------
select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin, validadora de tess y busy
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto, validador de kid, kid2, liam y opened
select tests.make_user('b0000000-0000-0000-0000-000000000001', 'carol@test.dev'); -- admin de otro hogar

insert into public.households (id, name, template) values
  ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_young_kids'),
  ('11111111-0000-0000-0000-00000000000b', 'Hogar B', 'couple');
insert into public.household_rules (household_id) values ('11111111-0000-0000-0000-00000000000a');
insert into public.streak_bonus_tiers (household_id, weeks, bonus_pct) values
  ('11111111-0000-0000-0000-00000000000a', 1, 0), ('11111111-0000-0000-0000-00000000000a', 2, 10),
  ('11111111-0000-0000-0000-00000000000a', 3, 20), ('11111111-0000-0000-0000-00000000000a', 4, 30);
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-00000000000a', null, 'Kid', 'child'),
  ('22222222-0000-0000-0000-0000000000c2', '11111111-0000-0000-0000-00000000000a', null, 'Kid2', 'child'),
  ('22222222-0000-0000-0000-0000000000c3', '11111111-0000-0000-0000-00000000000a', null, 'Liam', 'child'),
  ('22222222-0000-0000-0000-0000000000c4', '11111111-0000-0000-0000-00000000000a', null, 'Opened', 'child'),
  ('22222222-0000-0000-0000-0000000000d1', '11111111-0000-0000-0000-00000000000a', null, 'Tess', 'teen'),
  ('22222222-0000-0000-0000-0000000000d2', '11111111-0000-0000-0000-00000000000a', null, 'Busy', 'teen'),
  ('22222222-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000001', 'Carol', 'admin');
insert into public.member_validators (member_id, validator_member_id) values
  ('22222222-0000-0000-0000-0000000000c1', '22222222-0000-0000-0000-0000000000a2'),
  ('22222222-0000-0000-0000-0000000000c2', '22222222-0000-0000-0000-0000000000a2'),
  ('22222222-0000-0000-0000-0000000000c3', '22222222-0000-0000-0000-0000000000a2'),
  ('22222222-0000-0000-0000-0000000000c4', '22222222-0000-0000-0000-0000000000a2'),
  ('22222222-0000-0000-0000-0000000000d1', '22222222-0000-0000-0000-0000000000a1'),
  ('22222222-0000-0000-0000-0000000000d2', '22222222-0000-0000-0000-0000000000a1');

insert into public.tasks (id, household_id, name, points_per_time, kind, weekly_quantity, is_priority) values
  ('33333333-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'Lavar platos', 10, 'assigned', 7, false),
  ('33333333-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'Sacar basura', 30, 'assigned', 1, true);

-- W1 en revisión (kid, kid2, tess, busy); W2 en revisión (liam); W3 abierta (opened).
insert into public.weeks (id, household_id, start_date, end_date, status) values
  ('44444444-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', '2026-11-02', '2026-11-08', 'in_review'),
  ('44444444-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', '2026-11-09', '2026-11-15', 'in_review'),
  ('44444444-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', '2026-11-16', '2026-11-22', 'open');

insert into public.week_assignments (id, week_id, task_id, member_id, source, quota, points_snapshot, priority_snapshot, completed_times) values
  ('55555555-0000-0000-0000-0000000000a1', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000c1', 'assigned', 7, 10, false, 7),
  ('55555555-0000-0000-0000-0000000000a2', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000c1', 'assigned', 1, 30, true, 1),
  ('55555555-0000-0000-0000-0000000000a3', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000c2', 'assigned', 1, 30, false, 0),
  ('55555555-0000-0000-0000-0000000000a4', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000d1', 'assigned', 7, 10, false, 7),
  ('55555555-0000-0000-0000-0000000000a5', '44444444-0000-0000-0000-0000000000a1', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000d2', 'assigned', 2, 10, false, 1),
  ('55555555-0000-0000-0000-0000000000a6', '44444444-0000-0000-0000-0000000000a2', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000c3', 'assigned', 3, 10, false, 3),
  ('55555555-0000-0000-0000-0000000000a7', '44444444-0000-0000-0000-0000000000a3', '33333333-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000c4', 'assigned', 3, 10, false, 3);
insert into public.member_week_modes (member_id, week_id, mode) values
  ('22222222-0000-0000-0000-0000000000d2', '44444444-0000-0000-0000-0000000000a1', 'busy');
insert into public.week_reviews (id, week_id, member_id) values
  ('77777777-0000-0000-0000-0000000000c1', '44444444-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000c1'),
  ('77777777-0000-0000-0000-0000000000c2', '44444444-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000c2'),
  ('77777777-0000-0000-0000-0000000000d1', '44444444-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000d1'),
  ('77777777-0000-0000-0000-0000000000d2', '44444444-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000d2'),
  ('77777777-0000-0000-0000-0000000000c3', '44444444-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000c3'),
  ('77777777-0000-0000-0000-0000000000c4', '44444444-0000-0000-0000-0000000000a3', '22222222-0000-0000-0000-0000000000c4');

update public.member_balances set balance = 20 where member_id = '22222222-0000-0000-0000-0000000000c1';
update public.member_balances set balance = 5 where member_id = '22222222-0000-0000-0000-0000000000c2';
update public.member_streaks set current_weeks = 1 where member_id = '22222222-0000-0000-0000-0000000000d1';
update public.member_streaks set current_weeks = 3 where member_id = '22222222-0000-0000-0000-0000000000d2';

-- Autorización -----------------------------------------------------------------------------------
select tests.anon();
select throws_ok($$select public.confirm_review('77777777-0000-0000-0000-0000000000c1')$$, '42501', null, 'anon no confirma');
select tests.login('b0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.confirm_review('77777777-0000-0000-0000-0000000000c1')$$, '42501', null, 'otro hogar no confirma');
select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.confirm_review('77777777-0000-0000-0000-0000000000c1')$$, '42501', null,
  'un admin que no es el validador asignado no confirma');
select throws_ok($$select public.apply_ledger_entry('11111111-0000-0000-0000-00000000000a', '22222222-0000-0000-0000-0000000000c1', null, 'adjustment', 999, null, 'hack')$$,
  '42501', null, 'apply_ledger_entry no es API pública');

-- Validador con excepciones: kid (platos 5/7 con comentario, basura prioritaria incompleta) ------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.confirm_review('77777777-0000-0000-0000-0000000000c1',
  '[{"assignment_id":"55555555-0000-0000-0000-0000000000a1","completed":5,"comment":"faltó el finde"},
    {"assignment_id":"55555555-0000-0000-0000-0000000000a2","completed":0}]'::jsonb)$$, 'el validador confirma con excepciones');
select tests.reset();
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000c1'), 30,
  'saldo: 20 + 50 (platos) - 10 (2 incompletas) - 30 (prioritaria al 100 %)');
select is((select sum(applied_amount)::int from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000c1'), 10,
  'el ledger suma el cambio de saldo (+50 -10 -30)');
select is((select count(*)::int from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000c1'), 3, 'tres movimientos en el ledger');
select is((select review_comment from public.week_assignments where id = '55555555-0000-0000-0000-0000000000a1'), 'faltó el finde', 'el comentario quedó guardado');
select is((select current_weeks from public.member_streaks where member_id = '22222222-0000-0000-0000-0000000000c1'), 0::smallint, 'racha en 0 (semana no perfecta)');
select is((select status::text from public.week_reviews where id = '77777777-0000-0000-0000-0000000000c1'), 'confirmed', 'revisión confirmada');
select is((select reviewed_by from public.week_reviews where id = '77777777-0000-0000-0000-0000000000c1'), '22222222-0000-0000-0000-0000000000a2'::uuid, 'queda registrado quién revisó');

-- Idempotencia ------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.confirm_review('77777777-0000-0000-0000-0000000000c1')$$, '55000', null, 'no se puede confirmar dos veces');
select tests.reset();
select lives_ok($$select public.finalize_review('77777777-0000-0000-0000-0000000000c1', null, null, 'auto_closed')$$, 'correr el cierre otra vez no falla');
select is((select count(*)::int from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000c1'), 3, 'cierre repetido: el ledger no cambia');
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000c1'), 30, 'cierre repetido: el saldo no cambia');

-- Saldo mínimo 0 ----------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.confirm_review('77777777-0000-0000-0000-0000000000c2', '[{"assignment_id":"55555555-0000-0000-0000-0000000000a3","completed":0}]');
select tests.reset();
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000c2'), 0, 'saldo mínimo 0 (tenía 5 y la resta era 15)');
select is((select raw_amount || '/' || applied_amount from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000c2' and kind = 'penalty'), '-15/-5',
  'el ledger guarda el monto teórico (-15) y el aplicado (-5)');

-- Racha perfecta con bonus y modo ocupado ---------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
select public.confirm_review('77777777-0000-0000-0000-0000000000d1');
select public.confirm_review('77777777-0000-0000-0000-0000000000d2');
select tests.reset();
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000d1'), 77, 'semana perfecta con racha 1: 70 + bonus 10 % (7)');
select is((select current_weeks from public.member_streaks where member_id = '22222222-0000-0000-0000-0000000000d1'), 2::smallint, 'la racha pasa a 2');
select is((select balance from public.member_balances where member_id = '22222222-0000-0000-0000-0000000000d2'), 10, 'ocupado: suma lo que hizo y no resta');
select is((select current_weeks from public.member_streaks where member_id = '22222222-0000-0000-0000-0000000000d2'), 3::smallint, 'ocupado: la racha queda en pausa');

-- Cierre de la semana ------------------------------------------------------------------------------------------------------------
select is((select status::text || '/' || closed_reason::text from public.weeks where id = '44444444-0000-0000-0000-0000000000a1'), 'closed/review',
  'con todas las revisiones hechas la semana se cierra');

-- Errores de entrada --------------------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.confirm_review('77777777-0000-0000-0000-0000000000c3', '[{"assignment_id":"55555555-0000-0000-0000-0000000000a6","completed":9}]')$$,
  '23514', null, 'contador mayor a la cuota');
select throws_ok($$select public.confirm_review('77777777-0000-0000-0000-0000000000c3', '[{"assignment_id":"55555555-0000-0000-0000-0000000000a1","completed":0}]')$$,
  '22023', null, 'asignación de otra persona');
select throws_ok($$select public.confirm_review('77777777-0000-0000-0000-0000000000c4')$$, '55000', null, 'la semana abierta todavía no se revisa');

select * from finish();
rollback;
