-- Migración 8: recompensas, vales y canjes.
--
-- Decisiones (también en BITACORA.md):
--  * Los puntos se descuentan AL APROBAR (ADR 003); al pedir y al aprobar se verifica el saldo.
--  * Aprueba un admin o adulto, nunca el propio pedido salvo que sea el único adulto del hogar (decisión 5).
--  * Audiencia: 'adults' = admin/adult; 'minors' = child/teen; 'all' = todos (decisión 3).
--  * Recompensas compartidas: el pedido lleva las contribuciones de cada uno y suman el costo exacto.
--    En v1 un adulto aprueba y los puntos de cada contribuyente se descuentan sin pedirle confirmación.

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  icon text,
  cost integer not null check (cost >= 1),
  audience public.reward_audience not null default 'all',
  is_shared boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index rewards_household_idx on public.rewards (household_id);

create table public.vouchers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  reward_id uuid not null references public.rewards (id) on delete cascade,
  requested_by uuid not null references public.members (id) on delete cascade,
  status public.voucher_status not null default 'requested',
  cost_snapshot integer not null check (cost_snapshot >= 1),
  approved_by uuid references public.members (id) on delete set null,
  approved_at timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index vouchers_household_idx on public.vouchers (household_id, status);
create index vouchers_requested_by_idx on public.vouchers (requested_by);

create table public.voucher_contributions (
  voucher_id uuid not null references public.vouchers (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  points integer not null check (points >= 1),
  primary key (voucher_id, member_id)
);

alter table public.rewards enable row level security;
alter table public.vouchers enable row level security;
alter table public.voucher_contributions enable row level security;

revoke all on public.rewards, public.vouchers, public.voucher_contributions from anon, authenticated;

-- rewards: todos ven; solo el admin configura.
grant select, delete on public.rewards to authenticated;
grant insert (household_id, name, icon, cost, audience, is_shared, active) on public.rewards to authenticated;
grant update (name, icon, cost, audience, is_shared, active) on public.rewards to authenticated;
create policy rewards_select on public.rewards for select to authenticated
  using (public.is_member_of(household_id));
create policy rewards_insert on public.rewards for insert to authenticated
  with check (public.is_admin_of(household_id));
create policy rewards_update on public.rewards for update to authenticated
  using (public.is_admin_of(household_id)) with check (public.is_admin_of(household_id));
create policy rewards_delete on public.rewards for delete to authenticated
  using (public.is_admin_of(household_id));

-- vouchers y contribuciones: lectura para el hogar; todo lo demás por RPC.
grant select on public.vouchers, public.voucher_contributions to authenticated;
create policy vouchers_select on public.vouchers for select to authenticated
  using (public.is_member_of(household_id));
create policy voucher_contributions_select on public.voucher_contributions for select to authenticated
  using (exists (select 1 from public.vouchers v where v.id = voucher_id and public.is_member_of(v.household_id)));

-- ---------------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------------

-- p_contributions: [{member_id, points}] (solo para recompensas compartidas).
create function public.request_voucher(
  p_reward_id uuid,
  p_member_id uuid default null,
  p_contributions jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reward public.rewards;
  v_member public.members;
  v_id uuid;
  v_c jsonb;
  v_sum integer := 0;
  v_pts integer;
  v_payer uuid;
  v_balance integer;
begin
  select * into v_reward from public.rewards where id = p_reward_id;
  if not found or not public.is_member_of(v_reward.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if not v_reward.active then
    raise exception 'La recompensa no está disponible' using errcode = '22023';
  end if;

  select * into v_member from public.members m
    where m.id = coalesce(p_member_id, public.current_member_in(v_reward.household_id))
      and m.household_id = v_reward.household_id and m.removed_at is null;
  if not found or not public.can_act_as(v_member.id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  if (v_reward.audience = 'adults' and v_member.role not in ('admin', 'adult'))
     or (v_reward.audience = 'minors' and v_member.role not in ('child', 'teen')) then
    raise exception 'Esta recompensa no es para este perfil' using errcode = '22023';
  end if;

  if v_reward.is_shared then
    if p_contributions is null or jsonb_typeof(p_contributions) <> 'array' or jsonb_array_length(p_contributions) = 0 then
      raise exception 'Una recompensa compartida necesita contribuciones' using errcode = '22023';
    end if;
    for v_c in select value from jsonb_array_elements(p_contributions) loop
      v_payer := (v_c ->> 'member_id')::uuid;
      v_pts := (v_c ->> 'points')::integer;
      if v_pts is null or v_pts < 1 or not exists (
        select 1 from public.members m where m.id = v_payer and m.household_id = v_reward.household_id and m.removed_at is null
      ) then
        raise exception 'Contribución inválida' using errcode = '22023';
      end if;
      select b.balance into v_balance from public.member_balances b where b.member_id = v_payer;
      if v_balance < v_pts then
        raise exception 'Saldo insuficiente' using errcode = '23514';
      end if;
      v_sum := v_sum + v_pts;
    end loop;
    if v_sum <> v_reward.cost then
      raise exception 'Las contribuciones tienen que sumar exactamente %', v_reward.cost using errcode = '22023';
    end if;
  else
    if p_contributions is not null and jsonb_typeof(p_contributions) = 'array' and jsonb_array_length(p_contributions) > 0 then
      raise exception 'Esta recompensa no es compartida' using errcode = '22023';
    end if;
    select b.balance into v_balance from public.member_balances b where b.member_id = v_member.id;
    if v_balance < v_reward.cost then
      raise exception 'Saldo insuficiente' using errcode = '23514';
    end if;
  end if;

  insert into public.vouchers (household_id, reward_id, requested_by, cost_snapshot)
    values (v_reward.household_id, v_reward.id, v_member.id, v_reward.cost)
    returning id into v_id;

  if v_reward.is_shared then
    insert into public.voucher_contributions (voucher_id, member_id, points)
      select v_id, (c ->> 'member_id')::uuid, (c ->> 'points')::integer
      from jsonb_array_elements(p_contributions) as c;
  end if;
  return v_id;
end;
$$;

-- Quien puede aprobar o rechazar: admin o adulto del hogar; su propio pedido solo si es el único adulto.
create function public._voucher_reviewer(p_voucher public.vouchers)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := public.current_member_in(p_voucher.household_id);
  v_adults integer;
begin
  if v_me is null or public.member_role_in(p_voucher.household_id) not in ('admin', 'adult') then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_voucher.requested_by = v_me then
    select count(*) into v_adults from public.members m
      where m.household_id = p_voucher.household_id and m.removed_at is null and m.role in ('admin', 'adult');
    if v_adults > 1 then
      raise exception 'No se puede aprobar el propio canje' using errcode = '42501';
    end if;
  end if;
  return v_me;
end;
$$;

create function public.approve_voucher(p_voucher_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_voucher public.vouchers;
  v_me uuid;
  v_c record;
begin
  select * into v_voucher from public.vouchers where id = p_voucher_id for update;
  if not found or not public.is_member_of(v_voucher.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  v_me := public._voucher_reviewer(v_voucher);
  if v_voucher.status <> 'requested' then
    raise exception 'El vale ya no está pedido' using errcode = '55000';
  end if;

  -- Los puntos se descuentan ahora. Si alguien no alcanza, apply_ledger_entry rechaza y se revierte todo.
  if exists (select 1 from public.voucher_contributions c where c.voucher_id = v_voucher.id) then
    for v_c in select c.member_id, c.points from public.voucher_contributions c where c.voucher_id = v_voucher.id order by c.member_id loop
      perform public.apply_ledger_entry(v_voucher.household_id, v_c.member_id, null, 'redemption',
        -v_c.points, v_voucher.id, 'voucher:' || v_voucher.id || ':redeem:' || v_c.member_id);
    end loop;
  else
    perform public.apply_ledger_entry(v_voucher.household_id, v_voucher.requested_by, null, 'redemption',
      -v_voucher.cost_snapshot, v_voucher.id, 'voucher:' || v_voucher.id || ':redeem:' || v_voucher.requested_by);
  end if;

  update public.vouchers set status = 'approved', approved_by = v_me, approved_at = now() where id = v_voucher.id;
end;
$$;

create function public.reject_voucher(p_voucher_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_voucher public.vouchers;
  v_me uuid;
begin
  select * into v_voucher from public.vouchers where id = p_voucher_id for update;
  if not found or not public.is_member_of(v_voucher.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  v_me := public._voucher_reviewer(v_voucher);
  if v_voucher.status <> 'requested' then
    raise exception 'El vale ya no está pedido' using errcode = '55000';
  end if;
  update public.vouchers set status = 'rejected', approved_by = v_me, approved_at = now() where id = v_voucher.id;
end;
$$;

-- Quien pidió (o un adulto por un niño) cancela un pedido que todavía no se resolvió.
create function public.cancel_voucher(p_voucher_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_voucher public.vouchers;
begin
  select * into v_voucher from public.vouchers where id = p_voucher_id for update;
  if not found or not public.can_act_as(v_voucher.requested_by) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_voucher.status <> 'requested' then
    raise exception 'El vale ya no está pedido' using errcode = '55000';
  end if;
  update public.vouchers set status = 'cancelled' where id = v_voucher.id;
end;
$$;

-- Marcar como usado: admin/adulto, o el adolescente dueño del vale. Los niños lo usan con un adulto.
create function public.use_voucher(p_voucher_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_voucher public.vouchers;
  v_role public.member_role;
begin
  select * into v_voucher from public.vouchers where id = p_voucher_id for update;
  if not found or not public.is_member_of(v_voucher.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  v_role := public.member_role_in(v_voucher.household_id);
  if not (v_role in ('admin', 'adult')
          or (v_role = 'teen' and v_voucher.requested_by = public.current_member_in(v_voucher.household_id))) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_voucher.status <> 'approved' then
    raise exception 'El vale no está aprobado' using errcode = '55000';
  end if;
  update public.vouchers set status = 'used', used_at = now() where id = v_voucher.id;
end;
$$;

revoke execute on function
  public.request_voucher(uuid, uuid, jsonb), public._voucher_reviewer(public.vouchers),
  public.approve_voucher(uuid), public.reject_voucher(uuid), public.cancel_voucher(uuid), public.use_voucher(uuid)
  from public, anon, authenticated;
grant execute on function
  public.request_voucher(uuid, uuid, jsonb), public.approve_voucher(uuid), public.reject_voucher(uuid),
  public.cancel_voucher(uuid), public.use_voucher(uuid)
  to authenticated;
