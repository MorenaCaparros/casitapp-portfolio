-- Migración 11: has_pin().
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');
select tests.make_user('b0000000-0000-0000-0000-000000000001', 'carol@test.dev');
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'couple');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'admin');

select tests.anon();
select throws_ok($$select public.has_pin()$$, '42501', null, 'anon no puede consultar');

select tests.login('a0000000-0000-0000-0000-000000000002');
select is(public.has_pin(), false, 'sin PIN');
select public.set_pin('1234');
select is(public.has_pin(), true, 'con PIN');

select tests.login('b0000000-0000-0000-0000-000000000001');
select is(public.has_pin(), false, 'un usuario sin hogar no tiene PIN');

select * from finish();
rollback;
