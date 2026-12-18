-- Migración 21: tareas y recompensas sugeridas para hogares nuevos (valores de la especificación).
--  * _load_default_catalog(household): carga las que falten (por nombre; no duplica ni pisa cambios).
--    En un hogar de pareja se omiten las pensadas para chicos y para la familia.
--  * create_household ahora las carga por defecto (p_with_defaults = false para empezar vacío).
--  * load_default_catalog(household): lo mismo, a pedido del administrador (para hogares que ya existían).

create function public._load_default_catalog(p_household_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_template public.household_template;
  v_added integer := 0;
  v_n integer;
begin
  select h.template into v_template from public.households h where h.id = p_household_id;
  if not found then
    raise exception 'Hogar inexistente' using errcode = '22023';
  end if;

  insert into public.tasks (household_id, name, icon, effort, points_per_time, kind, weekly_quantity, rotation_enabled, max_per_week)
  select p_household_id, d.name, d.icon, d.effort::public.task_effort, d.points, d.kind::public.task_kind, d.qty, d.rotation, d.max_per_week
  from (values
    ('Lavar los platos', '🍽️', 'medium', 5, 'shared', 14, false, null),
    ('Hacer la cama', '🛏️', 'low', 2, 'assigned', 7, true, null),
    ('Barrer', '🧹', 'high', 8, 'assigned', 2, true, null),
    ('Pasar el trapo', '🧽', 'high', 10, 'assigned', 1, true, null),
    ('Limpiar el baño', '🚽', 'very_high', 15, 'assigned', 1, true, null),
    ('Limpiar la cocina (mesada, hornallas)', '🍳', 'high', 10, 'assigned', 2, true, null),
    ('Sacar la basura', '🗑️', 'low', 3, 'shared', 7, false, null),
    ('Lavar la ropa', '🧺', 'high', 8, 'assigned', 2, true, null),
    ('Colgar y doblar la ropa', '👕', 'medium', 6, 'assigned', 2, true, null),
    ('Cocinar', '🍲', 'high', 10, 'shared', 7, false, null),
    ('Ordenar el cuarto', '🧸', 'medium', 4, 'assigned', 3, true, null),
    ('Pasear o alimentar a la mascota', '🐕', 'medium', 4, 'shared', 7, false, null),
    ('Hacer las compras', '🛒', 'high', 10, 'free', null, false, 2),
    ('Regar las plantas', '🪴', 'low', 3, 'free', null, false, 3),
    ('Lavar el auto', '🚗', 'very_high', 15, 'free', null, false, 1),
    ('Limpiar heladera o ventanas', '🪟', 'very_high', 15, 'free', null, false, 1)
  ) as d (name, icon, effort, points, kind, qty, rotation, max_per_week)
  where not exists (select 1 from public.tasks t where t.household_id = p_household_id and lower(t.name) = lower(d.name));
  get diagnostics v_n = row_count;
  v_added := v_added + v_n;

  insert into public.rewards (household_id, name, icon, cost, audience, is_shared)
  select p_household_id, d.name, d.icon, d.cost, d.audience::public.reward_audience, d.shared
  from (values
    ('1 h de Play o compu', '🎮', 60, 'all', false, false),
    ('Elegir la película o la serie', '🎬', 40, 'all', false, false),
    ('Elegir qué se come', '🍕', 50, 'all', false, false),
    ('Postre o snack a elección', '🍨', 50, 'all', false, false),
    ('Un día sin lavar los platos', '🧼', 70, 'all', false, false),
    ('1 h de ocio solo', '🎧', 80, 'all', false, false),
    ('Desayuno en la cama', '🥐', 100, 'all', false, false),
    ('Quedarse despierto 30 min más', '🌙', 60, 'minors', false, true),
    ('1 h de ocio en pareja', '💑', 120, 'adults', false, false),
    ('1 h de ocio en familia', '👨‍👩‍👧‍👦', 120, 'all', true, true),
    ('Salida al cine', '🍿', 250, 'all', false, false),
    ('Salida a comer', '🍔', 300, 'all', false, false)
  ) as d (name, icon, cost, audience, shared, family_only)
  where (v_template <> 'couple' or not d.family_only)
    and not exists (select 1 from public.rewards r where r.household_id = p_household_id and lower(r.name) = lower(d.name));
  get diagnostics v_n = row_count;
  v_added := v_added + v_n;

  return v_added;
end;
$$;

create function public.load_default_catalog(p_household_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin_of(p_household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  return public._load_default_catalog(p_household_id);
end;
$$;

revoke execute on function public._load_default_catalog(uuid) from public, anon, authenticated;
revoke execute on function public.load_default_catalog(uuid) from public, anon;
grant execute on function public.load_default_catalog(uuid) to authenticated;

drop function public.create_household(text, public.household_template, text, text);

create or replace function public.create_household(
  p_name text,
  p_template public.household_template,
  p_timezone text default 'America/Argentina/Buenos_Aires',
  p_display_name text default null,
  p_with_defaults boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_household_id uuid;
  v_display text;
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '28000';
  end if;
  if exists (select 1 from public.members m where m.user_id = v_uid and m.removed_at is null) then
    raise exception 'Esta cuenta ya pertenece a un hogar' using errcode = '23505';
  end if;

  select coalesce(nullif(btrim(p_display_name), ''), nullif(split_part(u.email, '@', 1), ''), 'Admin')
    into v_display from auth.users u where u.id = v_uid;

  insert into public.households (name, template, timezone)
    values (p_name, p_template, coalesce(p_timezone, 'America/Argentina/Buenos_Aires'))
    returning id into v_household_id;
  insert into public.household_rules (household_id) values (v_household_id);
  insert into public.streak_bonus_tiers (household_id, weeks, bonus_pct)
    values (v_household_id, 1, 0), (v_household_id, 2, 10), (v_household_id, 3, 20), (v_household_id, 4, 30);
  insert into public.members (household_id, user_id, display_name, role)
    values (v_household_id, v_uid, coalesce(v_display, 'Admin'), 'admin');

  -- Tareas y recompensas sugeridas (editables): para que nadie arranque con el hogar vacío.
  if coalesce(p_with_defaults, true) then
    perform public._load_default_catalog(v_household_id);
  end if;

  return v_household_id;
end;
$$;

revoke execute on function public.create_household(text, public.household_template, text, text, boolean) from public, anon;
grant execute on function public.create_household(text, public.household_template, text, text, boolean) to authenticated;
