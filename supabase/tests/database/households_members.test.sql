-- Migración 2: RLS y reglas de integridad de hogares, miembros, validadores e invitaciones.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- Fixtures (como postgres) ------------------------------------------------
select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin hogar A
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto hogar A
select tests.make_user('a0000000-0000-0000-0000-000000000003', 'tina@test.dev');  -- adolescente con cuenta, hogar A
select tests.make_user('b0000000-0000-0000-0000-000000000001', 'carol@test.dev'); -- admin hogar B
select tests.make_user('c0000000-0000-0000-0000-000000000001', 'dave@test.dev');  -- sin hogar

insert into public.households (id, name, template) values
  ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens'),
  ('11111111-0000-0000-0000-00000000000b', 'Hogar B', 'couple');
insert into public.household_rules (household_id) values
  ('11111111-0000-0000-0000-00000000000a'), ('11111111-0000-0000-0000-00000000000b');
insert into public.streak_bonus_tiers (household_id, weeks, bonus_pct) values
  ('11111111-0000-0000-0000-00000000000a', 1, 0), ('11111111-0000-0000-0000-00000000000b', 1, 0);
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 'Tina', 'teen'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Kid', 'child'),
  ('22222222-0000-0000-0000-0000000000a5', '11111111-0000-0000-0000-00000000000a', null, 'Teo', 'teen'),
  ('22222222-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000001', 'Carol', 'admin');
insert into public.member_pins (member_id, pin_hash) values ('22222222-0000-0000-0000-0000000000a1', 'x');

-- Anónimo: sin acceso -----------------------------------------------------
select tests.anon();
select throws_ok($$select * from public.households$$, '42501', null, 'anon no lee households');
select throws_ok($$select * from public.members$$, '42501', null, 'anon no lee members');
select throws_ok($$select * from public.invitations$$, '42501', null, 'anon no lee invitations');

-- Aislamiento entre hogares -------------------------------------------------
select tests.login('b0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.members where household_id = '11111111-0000-0000-0000-00000000000a'), 0::bigint,
  'miembro de otro hogar no ve miembros del hogar A');
select is((select count(*) from public.households), 1::bigint, 'carol ve solo su hogar');
select is((select count(*) from public.household_rules), 1::bigint, 'carol ve solo las reglas de su hogar');
select is(tests.rows_affected($$update public.households set name = 'Hackeado' where id = '11111111-0000-0000-0000-00000000000a'$$),
  0::bigint, 'carol no edita el hogar A');

select tests.login('c0000000-0000-0000-0000-000000000001');
select is((select count(*) from public.households), 0::bigint, 'usuario sin hogar no ve nada');

-- Lectura dentro del hogar -------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select is((select count(*) from public.members), 5::bigint, 'bob ve los 5 miembros de su hogar');
select throws_ok($$select * from public.member_pins$$, '42501', null, 'nadie lee member_pins');

-- Solo el admin edita configuración ------------------------------------------
select is(tests.rows_affected($$update public.households set name = 'Nuevo' where id = '11111111-0000-0000-0000-00000000000a'$$),
  0::bigint, 'adulto no edita el hogar');
select is(tests.rows_affected($$update public.household_rules set half_done_pct = 10$$),
  0::bigint, 'adulto no edita las reglas');
select throws_ok($$insert into public.streak_bonus_tiers (household_id, weeks, bonus_pct) values ('11111111-0000-0000-0000-00000000000a', 9, 50)$$,
  '42501', null, 'adulto no crea tramos de racha');
select throws_ok($$insert into public.members (household_id, display_name, role) values ('11111111-0000-0000-0000-00000000000a', 'Nuevo', 'child')$$,
  '42501', null, 'adulto no crea perfiles');
select is(tests.rows_affected($$update public.members set role = 'admin' where id = '22222222-0000-0000-0000-0000000000a2'$$),
  0::bigint, 'adulto no se promueve a admin');
select is((select count(*) from public.invitations), 0::bigint, 'adulto no ve invitaciones');

select tests.login('a0000000-0000-0000-0000-000000000003');
select is(tests.rows_affected($$update public.household_rules set half_done_pct = 10$$),
  0::bigint, 'adolescente no edita las reglas');

select tests.login('a0000000-0000-0000-0000-000000000001');
select is(tests.rows_affected($$update public.households set name = 'Casa Alice' where id = '11111111-0000-0000-0000-00000000000a'$$),
  1::bigint, 'admin edita el hogar');
select is(tests.rows_affected($$update public.household_rules set half_done_pct = 40$$),
  1::bigint, 'admin edita las reglas');
select lives_ok($$insert into public.streak_bonus_tiers (household_id, weeks, bonus_pct) values ('11111111-0000-0000-0000-00000000000a', 5, 40)$$,
  'admin crea tramos de racha');
select lives_ok($$insert into public.members (household_id, display_name, role) values ('11111111-0000-0000-0000-00000000000a', 'Nina', 'child')$$,
  'admin crea un perfil de niño');
select throws_ok($$insert into public.members (household_id, display_name, role) values ('11111111-0000-0000-0000-00000000000a', 'Otro', 'admin')$$,
  '42501', null, 'admin no puede crear otro admin sin cuenta por insert');
select throws_ok($$insert into public.members (household_id, user_id, display_name, role) values ('11111111-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-000000000001', 'Dave', 'adult')$$,
  '42501', null, 'el cliente no puede fijar user_id');
select throws_ok($$update public.households set timezone = 'Marte/Olimpo' where id = '11111111-0000-0000-0000-00000000000a'$$,
  '22023', null, 'zona horaria inválida');
select throws_ok($$update public.members set role = 'adult' where id = '22222222-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'el hogar conserva al menos un admin');
select is(tests.rows_affected($$update public.members set display_name = 'Hack' where id = '22222222-0000-0000-0000-0000000000b1'$$),
  0::bigint, 'admin no edita miembros de otro hogar');
select throws_ok($$update public.members set analytics_enabled = true where id = '22222222-0000-0000-0000-0000000000a4'$$,
  '42501', null, 'el administrador no escribe el consentimiento de analítica');

-- Invitaciones ---------------------------------------------------------------
select lives_ok($$insert into public.invitations (household_id, role) values ('11111111-0000-0000-0000-00000000000a', 'adult')$$,
  'admin crea una invitación');
select is((select count(*) from public.invitations where char_length(code) >= 10 and created_by = '22222222-0000-0000-0000-0000000000a1'), 1::bigint,
  'la invitación tiene código largo y created_by = admin');
select throws_ok($$insert into public.invitations (household_id, role, target_member_id) values ('11111111-0000-0000-0000-00000000000a', 'teen', '22222222-0000-0000-0000-0000000000a4')$$,
  '23514', null, 'no se puede reclamar el perfil de un niño');

select * from finish();
rollback;
