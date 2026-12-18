-- Migración 3: create_household, accept_invitation, set_pin/verify_pin, remove_member.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Fixtures -------------------------------------------------------------------
select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- admin hogar A
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto hogar A
select tests.make_user('c0000000-0000-0000-0000-000000000001', 'dave@test.dev');  -- crea su hogar
select tests.make_user('d0000000-0000-0000-0000-000000000001', 'eve@test.dev');   -- se une por código
select tests.make_user('d0000000-0000-0000-0000-000000000002', 'frank@test.dev'); -- adolescente que reclama perfil
select tests.make_user('d0000000-0000-0000-0000-000000000003', 'gina@test.dev');  -- invitación vencida

insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens');
insert into public.household_rules (household_id) values ('11111111-0000-0000-0000-00000000000a');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a5', '11111111-0000-0000-0000-00000000000a', null, 'Teo', 'teen');

-- create_household -----------------------------------------------------------
select tests.anon();
select throws_ok($$select public.create_household('Casa', 'couple')$$, '42501', null, 'anon no puede crear hogares');

select tests.login('c0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.create_household('Casa', 'couple', 'Marte/Olimpo')$$, '22023', null, 'zona horaria inválida');
select lives_ok($$select public.create_household('Casa Dave', 'couple', 'America/Argentina/Buenos_Aires', 'Dave')$$, 'dave crea su hogar');
select is((select count(*) from public.members where role = 'admin' and display_name = 'Dave'), 1::bigint, 'dave quedó como admin');
select is((select count(*) from public.streak_bonus_tiers), 4::bigint, 'tramos de racha por defecto (4)');
select is((select half_done_pct from public.household_rules), 50::smallint, 'reglas por defecto creadas');
select throws_ok($$select public.create_household('Otra', 'couple')$$, '23505', null, 'una cuenta no puede tener dos hogares');

-- accept_invitation ------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000001');
insert into public.invitations (household_id, role) values ('11111111-0000-0000-0000-00000000000a', 'adult');
insert into public.invitations (household_id, role, target_member_id)
  values ('11111111-0000-0000-0000-00000000000a', 'teen', '22222222-0000-0000-0000-0000000000a5');

select tests.reset();
create temp table codes as
  select (select code from public.invitations where role = 'adult') as adult_code,
         (select code from public.invitations where role = 'teen') as teen_code;
grant select on codes to authenticated;
insert into public.invitations (household_id, role, expires_at, code)
  values ('11111111-0000-0000-0000-00000000000a', 'adult', now() - interval '1 day', 'EXPIRADA23');

select tests.login('d0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.accept_invitation('NOEXISTE99')$$, '22023', null, 'código inexistente');
select lives_ok($$select public.accept_invitation(lower((select adult_code from codes)), 'Eve')$$, 'eve acepta (código en minúsculas)');
select is((select count(*) from public.members where user_id = 'd0000000-0000-0000-0000-000000000001' and role = 'adult' and display_name = 'Eve'),
  1::bigint, 'eve quedó como adulta del hogar A');
select throws_ok($$select public.accept_invitation((select adult_code from codes))$$, '23505', null, 'eve ya está en un hogar');

select tests.login('d0000000-0000-0000-0000-000000000003');
select throws_ok($$select public.accept_invitation((select adult_code from codes))$$, '22023', null, 'invitación de un solo uso ya agotada');
select throws_ok($$select public.accept_invitation('EXPIRADA23')$$, '22023', null, 'invitación vencida');

select tests.reset();
update public.household_rules set allow_teen_accounts = false where household_id = '11111111-0000-0000-0000-00000000000a';
select tests.login('d0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.accept_invitation((select teen_code from codes))$$, '42501', null, 'hogar sin cuentas de adolescentes');
select tests.reset();
update public.household_rules set allow_teen_accounts = true where household_id = '11111111-0000-0000-0000-00000000000a';
select tests.login('d0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.accept_invitation((select teen_code from codes))$$, 'frank reclama el perfil de Teo');
select is((select user_id from public.members where id = '22222222-0000-0000-0000-0000000000a5'),
  'd0000000-0000-0000-0000-000000000002'::uuid, 'el perfil de Teo quedó vinculado a la cuenta de frank');

-- PIN ------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$select public.set_pin('abc')$$, '22023', null, 'PIN con letras');
select lives_ok($$select public.set_pin('1234')$$, 'bob fija su PIN');
select tests.reset();
select isnt((select pin_hash from public.member_pins where member_id = '22222222-0000-0000-0000-0000000000a2'), '1234', 'el PIN se guarda hasheado');
select tests.login('a0000000-0000-0000-0000-000000000002');
select is(public.verify_pin('22222222-0000-0000-0000-0000000000a2', '1234'), true, 'PIN correcto');
select throws_ok($$select public.verify_pin('22222222-0000-0000-0000-0000000000a1', '1234')$$, '42501', null, 'no se verifica el PIN de otro');
select is(public.verify_pin('22222222-0000-0000-0000-0000000000a2', '0000'), false, 'PIN incorrecto');
select public.verify_pin('22222222-0000-0000-0000-0000000000a2', '0000');
select public.verify_pin('22222222-0000-0000-0000-0000000000a2', '0000');
select public.verify_pin('22222222-0000-0000-0000-0000000000a2', '0000');
select public.verify_pin('22222222-0000-0000-0000-0000000000a2', '0000');
select is(public.verify_pin('22222222-0000-0000-0000-0000000000a2', '1234'), false, 'tras 5 fallos queda bloqueado aunque el PIN sea correcto');

-- remove_member ------------------------------------------------------------------------
select throws_ok($$select public.remove_member('22222222-0000-0000-0000-0000000000a5')$$, '42501', null, 'adulto no saca miembros');
select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.remove_member('22222222-0000-0000-0000-0000000000a2')$$, 'admin saca a bob');
select is((select removed_at is not null and user_id is null from public.members where id = '22222222-0000-0000-0000-0000000000a2'),
  true, 'bob quedó dado de baja y sin cuenta vinculada');
select throws_ok($$select public.remove_member('22222222-0000-0000-0000-0000000000a1')$$, '23514', null, 'no se puede sacar al único admin');

select * from finish();
rollback;
