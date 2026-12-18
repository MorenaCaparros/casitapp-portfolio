-- Guardia: toda función de `public` usada como valor por defecto de una columna tiene que poder ejecutarla
-- `authenticated` (quien inserta). Sin esto, crear la fila falla en la nube con "permission denied for function".
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(
  (select count(*)::int
     from pg_attrdef d
     join pg_depend dep on dep.objid = d.oid and dep.classid = 'pg_attrdef'::regclass and dep.refclassid = 'pg_proc'::regclass
     join pg_proc p on p.oid = dep.refobjid
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and not has_function_privilege('authenticated', p.oid, 'execute')),
  0, 'ninguna función de public usada como valor por defecto le niega el permiso a authenticated');

select ok(has_function_privilege('authenticated', 'public.generate_invite_code()', 'execute'),
  'authenticated puede generar el código de invitación');
select ok(not has_function_privilege('anon', 'public.generate_invite_code()', 'execute'),
  'y anon no');

select * from finish();
rollback;
