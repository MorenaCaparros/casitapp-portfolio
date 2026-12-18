-- Datos de desarrollo local (se cargan con `npm run db:reset`, nunca en producción).
-- Hogar de prueba con tareas y recompensas predeterminadas de la especificación.
--
-- Cuentas de prueba (contraseña de todas: casitapp123):
--   mama@casitapp.test  (admin)      papa@casitapp.test  (adulto)
-- Perfiles sin cuenta: Joaquín (adolescente, 15) y Mica (niña, 8). Se usan desde la sesión de un adulto.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'mama@casitapp.test', extensions.crypt('casitapp123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'papa@casitapp.test', extensions.crypt('casitapp123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', u.id::text, now(), now(), now()
from auth.users u where u.email in ('mama@casitapp.test', 'papa@casitapp.test');

-- Hogar, reglas y tramos de racha por defecto
insert into public.households (id, name, template, timezone)
  values ('11111111-0000-4000-8000-000000000001', 'Casa de prueba', 'family_teens', 'America/Argentina/Buenos_Aires');
insert into public.household_rules (household_id) values ('11111111-0000-4000-8000-000000000001');
insert into public.streak_bonus_tiers (household_id, weeks, bonus_pct) values
  ('11111111-0000-4000-8000-000000000001', 1, 0), ('11111111-0000-4000-8000-000000000001', 2, 10),
  ('11111111-0000-4000-8000-000000000001', 3, 20), ('11111111-0000-4000-8000-000000000001', 4, 30);

-- Miembros: los saldos y rachas se crean solos (trigger)
insert into public.members (id, household_id, user_id, display_name, role, color, birth_year) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Mamá', 'admin', '#e11d48', 1985),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'Papá', 'adult', '#2563eb', 1983),
  ('22222222-0000-4000-8000-000000000003', '11111111-0000-4000-8000-000000000001', null, 'Joaquín', 'teen', '#16a34a', 2011),
  ('22222222-0000-4000-8000-000000000004', '11111111-0000-4000-8000-000000000001', null, 'Mica', 'child', '#f59e0b', 2018);

-- Quién valida a quién
insert into public.member_validators (member_id, validator_member_id) values
  ('22222222-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002'),
  ('22222222-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001'),
  ('22222222-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001'),
  ('22222222-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001');

-- Tareas predeterminadas (esfuerzo según los rangos de CLAUDE.md: bajo 2-3, medio 4-6, alto 8-10, muy alto 15-20).
-- "Cuando haga falta" se carga como libre. Las asignadas rotan entre todos los miembros.
insert into public.tasks (household_id, name, icon, effort, points_per_time, kind, weekly_quantity, rotation_enabled) values
  ('11111111-0000-4000-8000-000000000001', 'Lavar los platos', '🍽️', 'medium', 5, 'shared', 14, false),
  ('11111111-0000-4000-8000-000000000001', 'Hacer la cama', '🛏️', 'low', 2, 'assigned', 7, true),
  ('11111111-0000-4000-8000-000000000001', 'Barrer', '🧹', 'high', 8, 'assigned', 2, true),
  ('11111111-0000-4000-8000-000000000001', 'Pasar el trapo', '🧽', 'high', 10, 'assigned', 1, true),
  ('11111111-0000-4000-8000-000000000001', 'Limpiar el baño', '🚽', 'very_high', 15, 'assigned', 1, true),
  ('11111111-0000-4000-8000-000000000001', 'Limpiar la cocina (mesada, hornallas)', '🍳', 'high', 10, 'assigned', 2, true),
  ('11111111-0000-4000-8000-000000000001', 'Sacar la basura', '🗑️', 'low', 3, 'shared', 7, false),
  ('11111111-0000-4000-8000-000000000001', 'Lavar la ropa', '🧺', 'high', 8, 'assigned', 2, true),
  ('11111111-0000-4000-8000-000000000001', 'Colgar y doblar la ropa', '👕', 'medium', 6, 'assigned', 2, true),
  ('11111111-0000-4000-8000-000000000001', 'Cocinar', '🍲', 'high', 10, 'shared', 7, false),
  ('11111111-0000-4000-8000-000000000001', 'Ordenar el cuarto', '🧸', 'medium', 4, 'assigned', 3, true),
  ('11111111-0000-4000-8000-000000000001', 'Pasear o alimentar a la mascota', '🐕', 'medium', 4, 'shared', 7, false);
-- Libres: máximo de veces por persona y por semana (la especificación sugiere 1, 2 o "cuando haga falta").
insert into public.tasks (household_id, name, icon, effort, points_per_time, kind, max_per_week) values
  ('11111111-0000-4000-8000-000000000001', 'Hacer las compras', '🛒', 'high', 10, 'free', 2),
  ('11111111-0000-4000-8000-000000000001', 'Regar las plantas', '🪴', 'low', 3, 'free', 3),
  ('11111111-0000-4000-8000-000000000001', 'Lavar el auto', '🚗', 'very_high', 15, 'free', 1),
  ('11111111-0000-4000-8000-000000000001', 'Limpiar heladera o ventanas', '🪟', 'very_high', 15, 'free', 1);

-- Recompensas predeterminadas ("Niños" = audiencia minors; "ocio en familia" se paga entre varios)
insert into public.rewards (household_id, name, icon, cost, audience, is_shared) values
  ('11111111-0000-4000-8000-000000000001', '1 h de Play o compu', '🎮', 60, 'all', false),
  ('11111111-0000-4000-8000-000000000001', 'Elegir la película o la serie', '🎬', 40, 'all', false),
  ('11111111-0000-4000-8000-000000000001', 'Elegir qué se come', '🍕', 50, 'all', false),
  ('11111111-0000-4000-8000-000000000001', 'Postre o snack a elección', '🍨', 50, 'all', false),
  ('11111111-0000-4000-8000-000000000001', 'Un día sin lavar los platos', '🧼', 70, 'all', false),
  ('11111111-0000-4000-8000-000000000001', '1 h de ocio solo', '🎧', 80, 'all', false),
  ('11111111-0000-4000-8000-000000000001', 'Desayuno en la cama', '🥐', 100, 'all', false),
  ('11111111-0000-4000-8000-000000000001', 'Quedarse despierto 30 min más', '🌙', 60, 'minors', false),
  ('11111111-0000-4000-8000-000000000001', '1 h de ocio en pareja', '💑', 120, 'adults', false),
  ('11111111-0000-4000-8000-000000000001', '1 h de ocio en familia', '👨‍👩‍👧‍👦', 120, 'all', true),
  ('11111111-0000-4000-8000-000000000001', 'Salida al cine', '🍿', 250, 'all', false),
  ('11111111-0000-4000-8000-000000000001', 'Salida a comer', '🍔', 300, 'all', false);

-- Categorías, frecuencias y desbloqueos de las sugeridas (el seed se carga después de las migraciones).
update public.tasks t set category = d.category
from (values
    ('Lavar los platos', 'kitchen'),
    ('Hacer la cama', 'cleaning'),
    ('Barrer', 'cleaning'),
    ('Pasar el trapo', 'cleaning'),
    ('Limpiar el baño', 'cleaning'),
    ('Limpiar la cocina (mesada, hornallas)', 'kitchen'),
    ('Sacar la basura', 'cleaning'),
    ('Lavar la ropa', 'laundry'),
    ('Colgar y doblar la ropa', 'laundry'),
    ('Cocinar', 'kitchen'),
    ('Ordenar el cuarto', 'kids'),
    ('Pasear o alimentar a la mascota', 'outdoor'),
    ('Hacer las compras', 'shopping'),
    ('Regar las plantas', 'outdoor'),
    ('Lavar el auto', 'outdoor'),
    ('Limpiar heladera o ventanas', 'cleaning')
  ) as d (name, category)
where lower(t.name) = lower(d.name) and t.category is null;

update public.rewards r set category = d.category
from (values
    ('1 h de Play o compu', 'play'),
    ('Elegir la película o la serie', 'play'),
    ('Elegir qué se come', 'food'),
    ('Postre o snack a elección', 'food'),
    ('Un día sin lavar los platos', 'rest'),
    ('1 h de ocio solo', 'rest'),
    ('Desayuno en la cama', 'food'),
    ('Quedarse despierto 30 min más', 'play'),
    ('1 h de ocio en pareja', 'outings'),
    ('1 h de ocio en familia', 'outings'),
    ('Salida al cine', 'outings'),
    ('Salida a comer', 'outings')
  ) as d (name, category)
where lower(r.name) = lower(d.name) and r.category is null;

update public.tasks t set cadence = 'daily'
from (values
    ('Cocinar'),
    ('Hacer la cama'),
    ('Lavar los platos'),
    ('Pasear o alimentar a la mascota'),
    ('Sacar la basura')
  ) as d (name)
where lower(t.name) = lower(d.name) and t.cadence = 'weekly' and t.kind <> 'free';

update public.rewards r set unlock_requires = d.requires, unlock_scope = d.scope, limit_period = d.period
from (values
    ('1 h de Play o compu', 'daily', 'me', 'day'),
    ('Elegir la película o la serie', 'daily', 'me', 'day'),
    ('Elegir qué se come', 'daily', 'me', 'day'),
    ('Postre o snack a elección', 'daily', 'me', 'day'),
    ('Quedarse despierto 30 min más', 'daily', 'me', 'day'),
    ('Un día sin lavar los platos', 'weekly', 'me', 'week'),
    ('1 h de ocio solo', 'weekly', 'me', 'week'),
    ('Desayuno en la cama', 'weekly', 'me', 'week'),
    ('1 h de ocio en pareja', 'weekly', 'all', 'week'),
    ('1 h de ocio en familia', 'weekly', 'all', 'week'),
    ('Salida al cine', 'weekly', 'all', 'week'),
    ('Salida a comer', 'weekly', 'all', 'month')
  ) as d (name, requires, scope, period)
where lower(r.name) = lower(d.name) and r.unlock_requires = 'none' and r.unlock_scope = 'me' and r.limit_period is null;
