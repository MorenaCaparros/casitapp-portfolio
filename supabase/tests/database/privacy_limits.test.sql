-- Migración 27: anonimizar al borrar la cuenta, vales abiertos, topes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

select tests.make_user('e0000000-0000-0000-0000-000000000001', 'admin@test.dev');
select tests.make_user('e0000000-0000-0000-0000-000000000002', 'otra@test.dev');
insert into public.households (id, name, template) values ('11111111-0000-0000-0000-0000000000e1', 'Hogar', 'couple');
insert into public.members (id, household_id, user_id, display_name, role, color, birth_year) values
  ('22222222-0000-0000-0000-0000000000e1', '11111111-0000-0000-0000-0000000000e1', 'e0000000-0000-0000-0000-000000000001', 'Ana', 'admin', '#111111', 1990),
  ('22222222-0000-0000-0000-0000000000e2', '11111111-0000-0000-0000-0000000000e1', 'e0000000-0000-0000-0000-000000000002', 'Beto', 'adult', '#222222', 1991);
insert into public.rewards (id, household_id, name, cost) values
  ('33333333-0000-0000-0000-0000000000e1', '11111111-0000-0000-0000-0000000000e1', 'Cine', 10);
insert into public.vouchers (id, household_id, reward_id, requested_by, status, cost_snapshot) values
  ('44444444-0000-0000-0000-0000000000e1', '11111111-0000-0000-0000-0000000000e1', '33333333-0000-0000-0000-0000000000e1',
   '22222222-0000-0000-0000-0000000000e2', 'approved', 10);

select tests.login('e0000000-0000-0000-0000-000000000001');
select throws_ok($$delete from public.rewards where id = '33333333-0000-0000-0000-0000000000e1'$$, '23514', null,
  'no se borra una recompensa con un vale sin usar');
select throws_ok($$update public.rewards set icon = repeat('x', 17)$$, '23514', null, 'el ícono tiene largo máximo');
select tests.reset();
update public.vouchers set status = 'used' where id = '44444444-0000-0000-0000-0000000000e1';
select tests.login('e0000000-0000-0000-0000-000000000001');
select lives_ok($$delete from public.rewards where id = '33333333-0000-0000-0000-0000000000e1'$$, 'usado el vale, se puede');

select throws_ok($$select public.register_push_token('cualquier cosa larga', 'ios')$$, '22023', null, 'solo tokens de Expo');
select public.register_push_token('ExponentPushToken[celular-' || n || ']', 'ios') from generate_series(1, 7) n;
select tests.reset();
select is((select count(*)::int from public.push_tokens where user_id = 'e0000000-0000-0000-0000-000000000001'), 5,
  'quedan a lo sumo 5 celulares');
select ok(exists (select 1 from public.push_tokens where token = 'ExponentPushToken[celular-7]'), 'incluido el último');

insert into public.tasks (household_id, name, points_per_time, kind)
  select '11111111-0000-0000-0000-0000000000e1', 'T' || n, 1, 'free' from generate_series(1, 300) n;
select throws_ok($$insert into public.tasks (household_id, name, points_per_time, kind)
  values ('11111111-0000-0000-0000-0000000000e1', 'una más', 1, 'free')$$, '23514', null, 'hay un máximo de tareas por hogar');

select tests.login('e0000000-0000-0000-0000-000000000002');
select lives_ok($$select public.delete_my_account()$$, 'borra su cuenta');
select tests.reset();
select is((select display_name from public.members where id = '22222222-0000-0000-0000-0000000000e2'), 'Ex integrante',
  'su nombre ya no queda');
select ok((select color is null and birth_year is null from public.members where id = '22222222-0000-0000-0000-0000000000e2'),
  'ni color ni año de nacimiento');

-- Borrar el hogar entero sigue funcionando aunque haya vales abiertos.
insert into public.rewards (id, household_id, name, cost) values
  ('33333333-0000-0000-0000-0000000000e2', '11111111-0000-0000-0000-0000000000e1', 'Helado', 5);
insert into public.vouchers (household_id, reward_id, requested_by, status, cost_snapshot) values
  ('11111111-0000-0000-0000-0000000000e1', '33333333-0000-0000-0000-0000000000e2', '22222222-0000-0000-0000-0000000000e1', 'approved', 5);
select tests.login('e0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.delete_my_account()$$, 'la última cuenta borra el hogar con sus vales');
select tests.reset();
select is((select count(*)::int from public.households where id = '11111111-0000-0000-0000-0000000000e1'), 0, 'no queda nada');

select * from finish();
rollback;
