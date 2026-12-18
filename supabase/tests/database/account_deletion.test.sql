-- Migración 9: delete_my_account.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'); -- único admin
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'bob@test.dev');   -- adulto
select tests.make_user('c0000000-0000-0000-0000-000000000001', 'dave@test.dev');  -- sin hogar

insert into public.households (id, name, template) values ('11111111-0000-0000-0000-00000000000a', 'Hogar A', 'family_teens');
insert into public.members (id, household_id, user_id, display_name, role) values
  ('22222222-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000001', 'Alice', 'admin'),
  ('22222222-0000-0000-0000-0000000000a2', '11111111-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000002', 'Bob', 'adult'),
  ('22222222-0000-0000-0000-0000000000a4', '11111111-0000-0000-0000-00000000000a', null, 'Kid', 'child');
insert into public.point_ledger (household_id, member_id, kind, raw_amount, applied_amount, idempotency_key) values
  ('11111111-0000-0000-0000-00000000000a', '22222222-0000-0000-0000-0000000000a2', 'adjustment', 10, 10, 'del:1');

select tests.anon();
select throws_ok($$select public.delete_my_account()$$, '42501', null, 'anon no borra cuentas');

select tests.login('a0000000-0000-0000-0000-000000000001');
select throws_ok($$select public.delete_my_account()$$, '23514', null, 'el único admin no borra su cuenta si quedan otros con cuenta');

select tests.login('a0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.delete_my_account()$$, 'un adulto borra su cuenta');
select tests.reset();
select is((select count(*)::int from auth.users where id = 'a0000000-0000-0000-0000-000000000002'), 0, 'se borró el usuario de auth');
select is((select removed_at is not null and user_id is null from public.members where id = '22222222-0000-0000-0000-0000000000a2'), true,
  'su perfil quedó dado de baja y desvinculado');
select is((select count(*)::int from public.point_ledger where member_id = '22222222-0000-0000-0000-0000000000a2'), 1, 'se conserva su historial de puntos');
select is((select count(*)::int from public.households where id = '11111111-0000-0000-0000-00000000000a'), 1, 'el hogar sigue existiendo');

select tests.login('a0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.delete_my_account()$$, 'el último con cuenta puede borrarla');
select tests.reset();
select is((select count(*)::int from public.households where id = '11111111-0000-0000-0000-00000000000a'), 0, 'sin cuentas, se borra el hogar (también el historial)');
select is((select count(*)::int from public.members where household_id = '11111111-0000-0000-0000-00000000000a'), 0, 'y los perfiles de niños');

select tests.login('c0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.delete_my_account()$$, 'una cuenta sin hogar también se puede borrar');

select * from finish();
rollback;
