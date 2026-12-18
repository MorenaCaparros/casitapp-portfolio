-- Migración 23: categorías de tareas y recompensas (para filtrar y buscar).
-- Lista fija (no editable por el hogar, para mantenerlo simple); sin categoría = "Otras".
--   Tareas: kitchen, cleaning, laundry, shopping, outdoor, kids, other
--   Recompensas: food, outings, rest, play, other

alter table public.tasks
  add column category text check (category in ('kitchen', 'cleaning', 'laundry', 'shopping', 'outdoor', 'kids', 'other'));
alter table public.rewards
  add column category text check (category in ('food', 'outings', 'rest', 'play', 'other'));

grant insert (category), update (category) on public.tasks to authenticated;
grant insert (category), update (category) on public.rewards to authenticated;

-- Las sugeridas que ya estaban cargadas (por nombre) reciben su categoría; no se toca lo que el hogar ya eligió.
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

-- Desde ahora las sugeridas se cargan con su categoría.
create or replace function public._load_default_catalog(p_household_id uuid)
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

  insert into public.tasks (household_id, name, icon, effort, points_per_time, kind, weekly_quantity, rotation_enabled, max_per_week, category)
  select p_household_id, d.name, d.icon, d.effort::public.task_effort, d.points, d.kind::public.task_kind, d.qty, d.rotation, d.max_per_week, d.category
  from (values
    ('Lavar los platos', '🍽️', 'medium', 5, 'shared', 14, false, null, 'kitchen'),
    ('Hacer la cama', '🛏️', 'low', 2, 'assigned', 7, true, null, 'cleaning'),
    ('Barrer', '🧹', 'high', 8, 'assigned', 2, true, null, 'cleaning'),
    ('Pasar el trapo', '🧽', 'high', 10, 'assigned', 1, true, null, 'cleaning'),
    ('Limpiar el baño', '🚽', 'very_high', 15, 'assigned', 1, true, null, 'cleaning'),
    ('Limpiar la cocina (mesada, hornallas)', '🍳', 'high', 10, 'assigned', 2, true, null, 'kitchen'),
    ('Sacar la basura', '🗑️', 'low', 3, 'shared', 7, false, null, 'cleaning'),
    ('Lavar la ropa', '🧺', 'high', 8, 'assigned', 2, true, null, 'laundry'),
    ('Colgar y doblar la ropa', '👕', 'medium', 6, 'assigned', 2, true, null, 'laundry'),
    ('Cocinar', '🍲', 'high', 10, 'shared', 7, false, null, 'kitchen'),
    ('Ordenar el cuarto', '🧸', 'medium', 4, 'assigned', 3, true, null, 'kids'),
    ('Pasear o alimentar a la mascota', '🐕', 'medium', 4, 'shared', 7, false, null, 'outdoor'),
    ('Hacer las compras', '🛒', 'high', 10, 'free', null, false, 2, 'shopping'),
    ('Regar las plantas', '🪴', 'low', 3, 'free', null, false, 3, 'outdoor'),
    ('Lavar el auto', '🚗', 'very_high', 15, 'free', null, false, 1, 'outdoor'),
    ('Limpiar heladera o ventanas', '🪟', 'very_high', 15, 'free', null, false, 1, 'cleaning')
  ) as d (name, icon, effort, points, kind, qty, rotation, max_per_week, category)
  where not exists (select 1 from public.tasks t where t.household_id = p_household_id and lower(t.name) = lower(d.name));
  get diagnostics v_n = row_count;
  v_added := v_added + v_n;

  insert into public.rewards (household_id, name, icon, cost, audience, is_shared, category)
  select p_household_id, d.name, d.icon, d.cost, d.audience::public.reward_audience, d.shared, d.category
  from (values
    ('1 h de Play o compu', '🎮', 60, 'all', false, false, 'play'),
    ('Elegir la película o la serie', '🎬', 40, 'all', false, false, 'play'),
    ('Elegir qué se come', '🍕', 50, 'all', false, false, 'food'),
    ('Postre o snack a elección', '🍨', 50, 'all', false, false, 'food'),
    ('Un día sin lavar los platos', '🧼', 70, 'all', false, false, 'rest'),
    ('1 h de ocio solo', '🎧', 80, 'all', false, false, 'rest'),
    ('Desayuno en la cama', '🥐', 100, 'all', false, false, 'food'),
    ('Quedarse despierto 30 min más', '🌙', 60, 'minors', false, true, 'play'),
    ('1 h de ocio en pareja', '💑', 120, 'adults', false, false, 'outings'),
    ('1 h de ocio en familia', '👨‍👩‍👧‍👦', 120, 'all', true, true, 'outings'),
    ('Salida al cine', '🍿', 250, 'all', false, false, 'outings'),
    ('Salida a comer', '🍔', 300, 'all', false, false, 'outings')
  ) as d (name, icon, cost, audience, shared, family_only, category)
  where (v_template <> 'couple' or not d.family_only)
    and not exists (select 1 from public.rewards r where r.household_id = p_household_id and lower(r.name) = lower(d.name));
  get diagnostics v_n = row_count;
  v_added := v_added + v_n;

  return v_added;
end;
$$;

revoke execute on function public._load_default_catalog(uuid) from public, anon, authenticated;
