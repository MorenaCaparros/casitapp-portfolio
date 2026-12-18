-- Migración 2: validadores (member_validators).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev');
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');
select tests.make_user('b0000000-0000-0000-0000-000000000001', 'carol@test.dev');

insert into public.households (id, name, template) values
  ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'couple'),
  ('11111111-0000-0000-0000-00000000000b', 'Hogar B', 'couple');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Kid', 'child'),
  ('22222222-0000-0000-0000-0000000000b1', '11111111-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-000000000001', 'Carol', 'admin');

select tests.login('a0000000-0000-0000-0000-000000000002');
select throws_ok($$insert into public.member_validators values ('22222222-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'adulto no asigna validadores');

select tests.login('b0000000-0000-0000-0000-000000000001');
select throws_ok($$insert into public.member_validators values ('22222222-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-0000000000a2')$$,
  '42501', null, 'admin de otro hogar no asigna validadores');

select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$insert into public.member_validators values ('22222222-0000-0000-0000-0000000000a4', '22222222-0000-0000-0000-0000000000a2')$$,
  'admin asigna a Bob como validador de Kid');
select throws_ok($$insert into public.member_validators values ('22222222-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000a4')$$,
  '23514', null, 'un niño no puede ser validador');
select throws_ok($$insert into public.member_validators values ('22222222-0000-0000-0000-0000000000a2', '22222222-0000-0000-0000-0000000000b1')$$,
  '23514', null, 'validador de otro hogar');

select tests.login('a0000000-0000-0000-0000-000000000002');
select is(public.is_validator_of('22222222-0000-0000-0000-0000000000a4'), true, 'bob es validador de Kid');
select is(public.is_validator_of('22222222-0000-0000-0000-0000000000a1'), false, 'bob no es validador de Alice');

select * from finish();
rollback;
