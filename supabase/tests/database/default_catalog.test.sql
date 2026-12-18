-- Migración 21: tareas y recompensas sugeridas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

select tests.make_user('a0000000-0000-0000-0000-000000000001', 'fam@test.dev');   -- hogar familiar con sugeridas
select tests.make_user('a0000000-0000-0000-0000-000000000002', 'par@test.dev');   -- hogar de pareja con sugeridas
select tests.make_user('a0000000-0000-0000-0000-000000000003', 'vac@test.dev');   -- hogar vacío a propósito
select tests.make_user('a0000000-0000-0000-0000-000000000004', 'adu@test.dev');   -- adulto no administrador

select tests.login('a0000000-0000-0000-0000-000000000001');
select public.create_household('Familia', 'family_young_kids', 'America/Argentina/Buenos_Aires', 'Fam') as fam \gset
select tests.login('a0000000-0000-0000-0000-000000000002');
select public.create_household('Pareja', 'couple', 'America/Argentina/Buenos_Aires', 'Par') as par \gset
select tests.login('a0000000-0000-0000-0000-000000000003');
select public.create_household('Vacía', 'couple', 'America/Argentina/Buenos_Aires', 'Vac', false) as vac \gset
select tests.reset();

-- Familia: todo el catálogo ---------------------------------------------------------------------------
select is((select count(*)::int from public.tasks where household_id = :'fam'), 18, 'familia: 18 tareas sugeridas');
select is((select count(*)::int from public.rewards where household_id = :'fam'), 12, 'familia: 12 recompensas sugeridas');
select is((select count(*)::int from public.tasks where household_id = :'fam' and kind = 'free' and max_per_week is not null), 4,
  'las 4 tareas libres vienen con su tope semanal');
select ok(not exists (select 1 from public.tasks where household_id = :'fam' and kind <> 'free' and weekly_quantity is null),
  'las asignadas y compartidas traen la cantidad por semana');
select is((select audience::text from public.rewards where household_id = :'fam' and name = 'Quedarse despierto 30 min más'), 'minors',
  'las de niños son solo para menores');
select is((select is_shared from public.rewards where household_id = :'fam' and name = '1 h de ocio en familia'), true, 'y la de familia queda marcada como compartida');

-- Pareja: sin lo pensado para chicos ni para la familia ------------------------------------------------------
select is((select count(*)::int from public.tasks where household_id = :'par'), 18, 'pareja: mismas 18 tareas');
select is((select count(*)::int from public.rewards where household_id = :'par'), 10, 'pareja: 10 recompensas (sin la de niños ni la de familia)');
select is((select count(*)::int from public.rewards where household_id = :'par' and name in ('Quedarse despierto 30 min más', '1 h de ocio en familia')), 0, 'las omitidas no están');

-- Vacío a pedido -----------------------------------------------------------------------------------------------
select is((select count(*)::int from public.tasks where household_id = :'vac') + (select count(*)::int from public.rewards where household_id = :'vac'), 0,
  'p_with_defaults = false: el hogar empieza vacío');

-- Cargar después (solo administradores), sin duplicar -----------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(public.load_default_catalog(:'vac'), 28, 'el administrador carga las sugeridas más tarde (18 tareas + 10 recompensas)');
select is(public.load_default_catalog(:'vac'), 0, 'y repetirlo no duplica nada');
select tests.reset();
update public.tasks set points_per_time = 99 where household_id = :'vac' and name = 'Barrer';
delete from public.tasks where household_id = :'vac' and name = 'Cocinar';
select tests.login('a0000000-0000-0000-0000-000000000003');
select is(public.load_default_catalog(:'vac'), 1, 'si se borró una, se vuelve a agregar solo esa');
select tests.reset();
select is((select points_per_time::int from public.tasks where household_id = :'vac' and name = 'Barrer'), 99, 'y no pisa lo que el administrador cambió');

insert into public.members (household_id, user_id, display_name, role)
  values (:'vac', 'a0000000-0000-0000-0000-000000000004', 'Adulto', 'adult');
select tests.login('a0000000-0000-0000-0000-000000000004');
select throws_ok(format($$select public.load_default_catalog(%L)$$, :'vac'), '42501', null, 'un adulto que no es administrador no puede');
select tests.anon();
select throws_ok(format($$select public.load_default_catalog(%L)$$, :'vac'), '42501', null, 'ni sin sesión');

select * from finish();
rollback;
