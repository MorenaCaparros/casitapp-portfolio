-- Helpers para los tests (se ejecuta primero por orden alfabético). Crea el schema `tests`
-- en la base LOCAL de pruebas; nunca va en una migración. Se limpia con `npm run db:reset`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Crea un usuario en auth.users (sin contraseña) y devuelve su id.
create or replace function tests.make_user(p_id uuid, p_email text)
returns uuid language plpgsql as $f$
begin
  insert into auth.users (id, aud, role, email)
  values (p_id, 'authenticated', 'authenticated', p_email)
  on conflict (id) do nothing;
  return p_id;
end;
$f$;

-- Simula una sesión de Supabase como ese usuario (rol authenticated).
create or replace function tests.login(p_uid uuid)
returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('role', 'authenticated', true);
end;
$f$;

-- Sesión anónima.
create or replace function tests.anon()
returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('role', 'anon', true);
end;
$f$;

-- Vuelve a postgres (para preparar datos o verificar sin RLS).
create or replace function tests.reset()
returns void language plpgsql as $f$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$f$;

-- Ejecuta un INSERT/UPDATE/DELETE como la sesión actual y devuelve cuántas filas tocó
-- (con RLS, filas no visibles cuentan como 0 en vez de dar error).
create or replace function tests.rows_affected(p_sql text)
returns bigint language plpgsql as $f$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$f$;

select pass('helpers listos');
select * from finish();
commit;
