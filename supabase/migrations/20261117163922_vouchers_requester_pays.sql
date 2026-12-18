-- Migración 10: el canje lo paga solo quien lo pide.
-- Decisión de la usuaria (2026-11-17): los puntos se descuentan a la persona que usa la recompensa;
-- nadie paga la recompensa de otro, tampoco en las compartidas ("1 h de ocio en familia" es de quien la pide).
-- Se elimina voucher_contributions. `rewards.is_shared` queda solo como etiqueta ("para hacer en familia").

drop function public.request_voucher(uuid, uuid, jsonb);
drop table public.voucher_contributions;

create function public.request_voucher(p_reward_id uuid, p_member_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reward public.rewards;
  v_member public.members;
  v_balance integer;
  v_id uuid;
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

  select b.balance into v_balance from public.member_balances b where b.member_id = v_member.id;
  if v_balance < v_reward.cost then
    raise exception 'Saldo insuficiente' using errcode = '23514';
  end if;

  insert into public.vouchers (household_id, reward_id, requested_by, cost_snapshot)
    values (v_reward.household_id, v_reward.id, v_member.id, v_reward.cost)
    returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.approve_voucher(p_voucher_id uuid)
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

  -- Se descuenta ahora, solo a quien pidió. Si ya no le alcanza, apply_ledger_entry rechaza.
  perform public.apply_ledger_entry(v_voucher.household_id, v_voucher.requested_by, null, 'redemption',
    -v_voucher.cost_snapshot, v_voucher.id, 'voucher:' || v_voucher.id || ':redeem:' || v_voucher.requested_by);

  update public.vouchers set status = 'approved', approved_by = v_me, approved_at = now() where id = v_voucher.id;
end;
$$;

revoke execute on function public.request_voucher(uuid, uuid) from public, anon;
grant execute on function public.request_voucher(uuid, uuid) to authenticated;
