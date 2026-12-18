-- Migración 13: acciones idempotentes para la cola sin conexión.
-- La app encola acciones simples cuando no hay internet y las reenvía al volver la conexión (o si la app se
-- cierra a mitad del envío). Para que reenviar nunca aplique dos veces, `take_free_task` y `request_voucher`
-- aceptan un `p_client_id` (uuid generado en el cliente): la primera vez hacen su trabajo y guardan el
-- resultado; los reintentos con el mismo id devuelven ese resultado sin repetir nada.
-- (Las demás acciones encoladas ya son idempotentes: marcar una tarea fija un valor absoluto y
-- confirm_review rechaza la segunda confirmación.)

create table public.processed_client_actions (
  client_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  result_id uuid,
  created_at timestamptz not null default now()
);
create index processed_client_actions_created_idx on public.processed_client_actions (created_at);

alter table public.processed_client_actions enable row level security;
revoke all on public.processed_client_actions from anon, authenticated;
-- Sin policies: solo la leen y escriben las funciones security definer.

drop function public.take_free_task(uuid, integer, uuid);
drop function public.request_voucher(uuid, uuid);

create function public.take_free_task(
  p_task_id uuid,
  p_times integer default 1,
  p_member_id uuid default null,
  p_client_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks;
  v_member public.members;
  v_week public.weeks;
  v_tz text;
  v_today date;
  v_id uuid;
begin
  if p_client_id is not null then
    -- Serializa los reintentos del mismo id y devuelve el resultado de la primera vez.
    perform pg_advisory_xact_lock(hashtextextended(p_client_id::text, 0));
    select a.result_id into v_id from public.processed_client_actions a
      where a.client_id = p_client_id and a.user_id = (select auth.uid());
    if found then
      return v_id;
    end if;
  end if;

  select * into v_task from public.tasks where id = p_task_id;
  if not found or not public.is_member_of(v_task.household_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_task.kind <> 'free' or not v_task.active then
    raise exception 'Solo se pueden tomar tareas libres activas' using errcode = '22023';
  end if;
  if p_times is null or p_times < 1 or p_times > 50 then
    raise exception 'La cantidad tiene que estar entre 1 y 50' using errcode = '22023';
  end if;

  select * into v_member from public.members m
    where m.id = coalesce(p_member_id, public.current_member_in(v_task.household_id))
      and m.household_id = v_task.household_id and m.removed_at is null;
  if not found or not public.can_act_as(v_member.id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select h.timezone into v_tz from public.households h where h.id = v_task.household_id;
  v_today := (now() at time zone v_tz)::date;
  select * into v_week from public.weeks w
    where w.household_id = v_task.household_id and w.status = 'open' and w.start_date <= v_today
    order by w.start_date desc limit 1;
  if not found then
    raise exception 'No hay una semana abierta' using errcode = '55000';
  end if;

  insert into public.week_assignments (week_id, task_id, member_id, source, quota, points_snapshot, priority_snapshot)
    values (v_week.id, v_task.id, v_member.id, 'free_taken', p_times, v_task.points_per_time, v_task.is_priority)
  on conflict (week_id, task_id, member_id) do update
    set quota = public.week_assignments.quota + p_times,
        completed_times = public.week_assignments.completed_times + p_times
  returning id into v_id;
  if p_client_id is not null then
    insert into public.processed_client_actions (client_id, user_id, result_id)
      values (p_client_id, (select auth.uid()), v_id);
  end if;
  return v_id;
end;
$$;

create function public.request_voucher(
  p_reward_id uuid,
  p_member_id uuid default null,
  p_client_id uuid default null
)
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
  if p_client_id is not null then
    -- Serializa los reintentos del mismo id y devuelve el resultado de la primera vez.
    perform pg_advisory_xact_lock(hashtextextended(p_client_id::text, 0));
    select a.result_id into v_id from public.processed_client_actions a
      where a.client_id = p_client_id and a.user_id = (select auth.uid());
    if found then
      return v_id;
    end if;
  end if;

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
  if p_client_id is not null then
    insert into public.processed_client_actions (client_id, user_id, result_id)
      values (p_client_id, (select auth.uid()), v_id);
  end if;
  return v_id;
end;
$$;

revoke execute on function public.take_free_task(uuid, integer, uuid, uuid), public.request_voucher(uuid, uuid, uuid)
  from public, anon;
grant execute on function public.take_free_task(uuid, integer, uuid, uuid), public.request_voucher(uuid, uuid, uuid)
  to authenticated;

-- Los ids se guardan solo el tiempo que puede tardar un reintento razonable.
select cron.schedule('purge_client_actions', '17 3 * * *',
  $cron$delete from public.processed_client_actions where created_at < now() - interval '30 days'$cron$);
