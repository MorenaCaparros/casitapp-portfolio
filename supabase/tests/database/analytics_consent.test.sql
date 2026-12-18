-- Migración 16: set_my_analytics.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto
select tests.make_user('a0000000-0000-0000-0000-000000000003', 'tina@test.dev');  -- adolescente con cuenta
select tests.make_user('b0000000-0000-0000-0000-000000000001', 'carol@test.dev'); -- sin hogar
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a3', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000003', 'Tina', 'teen');

select tests.anon();
select throws_ok($$select public.set_my_analytics(true)$$, '42501', null, 'anon no puede');

select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.set_my_analytics(true)$$, 'un adulto activa la analítica');
select is((select analytics_enabled from public.members where id = '22222222-0000-0000-0000-0000000000a2'), true, 'queda activada');
select lives_ok($$select public.set_my_analytics(false)$$, 'y la puede apagar');
select is((select analytics_enabled from public.members where id = '22222222-0000-0000-0000-0000000000a2'), false, 'queda apagada');

select tests.login('a0000000-0000-0000-0000-000000000003');
select throws_ok($$select public.set_my_analytics(true)$$, '42501', null, 'un adolescente no puede activarla');
select tests.login('b0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.set_my_analytics(false)$$, '42501', null, 'sin hogar tampoco');

select * from finish();
rollback;
