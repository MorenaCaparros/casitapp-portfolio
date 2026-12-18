-- Migración 23: categorías de tareas y recompensas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select tests.make_user('b0000000-0000-0000-0000-000000000001', 'cat@test.dev');
select tests.login('b0000000-0000-0000-0000-000000000001');
select public.create_household('Hogar cat', 'family_teens');
select tests.reset();

select is((select count(*)::int from public.tasks where category is null and household_id = (select id from public.households where name = 'Hogar cat')), 0, 'todas las tareas sugeridas traen categoría');
select is((select count(*)::int from public.rewards where category is null and household_id = (select id from public.households where name = 'Hogar cat')), 0, 'y las recompensas también');
select is((select category from public.tasks where name = 'Lavar la ropa' and household_id = (select id from public.households where name = 'Hogar cat')), 'laundry', 'Lavar la ropa es de ropa');
select is((select category from public.rewards where name = 'Salida al cine' and household_id = (select id from public.households where name = 'Hogar cat')), 'outings', 'Salida al cine es de salidas');

select tests.login('b0000000-0000-0000-0000-000000000001');
select is(tests.rows_affected($$update public.tasks set category = 'kids' where name = 'Barrer' and household_id = (select id from public.households where name = 'Hogar cat')$$), 1::bigint, 'el administrador cambia la categoría');
select throws_ok($$update public.tasks set category = 'inventada' where name = 'Barrer' and household_id = (select id from public.households where name = 'Hogar cat')$$, '23514', null, 'una categoría inventada se rechaza');
select throws_ok($$update public.rewards set category = 'inventada' where name = 'Salida al cine' and household_id = (select id from public.households where name = 'Hogar cat')$$, '23514', null, 'también en recompensas');
select is(tests.rows_affected($$update public.rewards set category = 'other' where name = 'Salida al cine' and household_id = (select id from public.households where name = 'Hogar cat')$$), 1::bigint, 'y se puede cambiar');
select tests.reset();

select * from finish();
rollback;
