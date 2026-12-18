-- Migración 17: notificaciones push. La base solo decide QUÉ avisar y a QUIÉN (bandeja de salida);
-- el envío lo hace la Edge Function `send-notifications` por el servicio de push de Expo.
--
-- Privacidad: los textos NUNCA llevan nombres, tareas ni recompensas (se ven en la pantalla bloqueada).
-- Solo se encola para quien tiene un token registrado (registrarlo es el consentimiento).

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

create table public.notifications_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  -- Evita avisar dos veces lo mismo (por ejemplo el recordatorio de la semana).
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts smallint not null default 0
);
create index notifications_outbox_pending_idx on public.notifications_outbox (created_at) where sent_at is null;

alter table public.push_tokens enable row level security;
alter table public.notifications_outbox enable row level security;
revoke all on public.push_tokens, public.notifications_outbox from anon, authenticated;
-- Sin policies: solo las funciones security definer y la Edge Function (service role) las tocan.

-- ---------------------------------------------------------------------------
-- Registro de tokens (desde la app)
-- ---------------------------------------------------------------------------

create function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '28000';
  end if;
  if p_token is null or char_length(p_token) not between 10 and 300 then
    raise exception 'Token inválido' using errcode = '22023';
  end if;
  -- Si el celular cambió de cuenta, el token pasa a la cuenta actual.
  insert into public.push_tokens (token, user_id, platform)
    values (p_token, (select auth.uid()), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end;
$$;

create function public.unregister_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_tokens where token = p_token and user_id = (select auth.uid());
end;
$$;

revoke execute on function public.register_push_token(text, text), public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text), public.unregister_push_token(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Encolar avisos
-- ---------------------------------------------------------------------------

create function public._notify(
  p_user_ids uuid[],
  p_kind text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb,
  p_dedupe text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications_outbox (user_id, kind, title, body, data, dedupe_key)
  select u.id, p_kind, p_title, p_body, p_data,
         case when p_dedupe is null then null else p_dedupe || ':' || u.id end
  from (select distinct x as id from unnest(p_user_ids) as x where x is not null) u
  where exists (select 1 from public.push_tokens t where t.user_id = u.id)
  on conflict (dedupe_key) do nothing;
end;
$$;

-- Adultos y admins con cuenta de un hogar, menos una persona (quien hizo la acción).
create function public._household_adult_users(p_household_id uuid, p_except_user uuid default null)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(m.user_id), '{}') from public.members m
  where m.household_id = p_household_id and m.removed_at is null and m.user_id is not null
    and m.role in ('admin', 'adult') and m.user_id is distinct from p_except_user;
$$;

-- 1) Revisión pendiente -> avisa a quienes validan a esa persona.
create function public.week_reviews_notify_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public._notify(
    (select coalesce(array_agg(v.user_id), '{}') from public.member_validators mv
       join public.members v on v.id = mv.validator_member_id
       where mv.member_id = new.member_id and v.user_id is not null and v.removed_at is null),
    'review_pending', 'Hay una semana para revisar', 'Entrá a CasitApp y confirmá con Todo OK.',
    jsonb_build_object('route', '/home'), 'review:' || new.id);
  return new;
end;
$$;
create trigger week_reviews_notify_insert after insert on public.week_reviews
  for each row execute function public.week_reviews_notify_insert();

-- 2) Revisión resuelta -> avisa a la persona (si tiene cuenta) que se acreditaron sus puntos.
create function public.week_reviews_notify_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'pending' and new.status in ('confirmed', 'auto_closed') then
    perform public._notify(
      (select array[m.user_id] from public.members m where m.id = new.member_id),
      'points_credited', 'Se acreditaron tus puntos', 'Mirá cómo quedó tu semana en CasitApp.',
      jsonb_build_object('route', '/home'), 'points:' || new.id);
  end if;
  return new;
end;
$$;
create trigger week_reviews_notify_update after update of status on public.week_reviews
  for each row execute function public.week_reviews_notify_update();

-- 3) Pedido de canje -> avisa a los adultos; resolución -> a quien pidió (si tiene cuenta).
create function public.vouchers_notify_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public._notify(
    public._household_adult_users(new.household_id,
      (select m.user_id from public.members m where m.id = new.requested_by)),
    'voucher_requested', 'Hay un pedido para aprobar', 'Alguien pidió una recompensa en CasitApp.',
    jsonb_build_object('route', '/vouchers'), 'voucher-req:' || new.id);
  return new;
end;
$$;
create trigger vouchers_notify_insert after insert on public.vouchers
  for each row execute function public.vouchers_notify_insert();

create function public.vouchers_notify_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'requested' and new.status in ('approved', 'rejected') then
    perform public._notify(
      (select array[m.user_id] from public.members m where m.id = new.requested_by),
      'voucher_resolved',
      case when new.status = 'approved' then 'Tu pedido fue aprobado' else 'Tu pedido no fue aprobado' end,
      'Mirá tus vales en CasitApp.', jsonb_build_object('route', '/vouchers'),
      'voucher-res:' || new.id || ':' || new.status);
  end if;
  return new;
end;
$$;
create trigger vouchers_notify_update after update of status on public.vouchers
  for each row execute function public.vouchers_notify_update();

-- 4) Intercambio propuesto -> avisa a quien tiene que responder (o a los adultos si es un niño).
create function public.task_swaps_notify_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_target public.members;
  v_household uuid;
  v_proposer_user uuid;
begin
  select m.* into v_target from public.week_assignments a join public.members m on m.id = a.member_id
    where a.id = new.to_assignment_id;
  v_household := v_target.household_id;
  select m.user_id into v_proposer_user from public.members m where m.id = new.proposed_by;
  perform public._notify(
    case when v_target.user_id is not null then array[v_target.user_id]
         else public._household_adult_users(v_household, v_proposer_user) end,
    'swap_proposed', 'Te proponen un intercambio', 'Entrá a CasitApp para aceptar o rechazar.',
    jsonb_build_object('route', '/home'), 'swap:' || new.id);
  return new;
end;
$$;
create trigger task_swaps_notify_insert after insert on public.task_swaps
  for each row execute function public.task_swaps_notify_insert();

-- 5) Recordatorio de mitad de semana: a quienes todavía tienen tareas por marcar. Una vez por semana y persona.
create function public.queue_midweek_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_week record;
  v_local timestamp;
  v_before integer;
  v_after integer;
begin
  select count(*) into v_before from public.notifications_outbox;
  for v_week in
    select w.id, w.start_date, w.end_date, h.timezone
    from public.weeks w join public.households h on h.id = w.household_id
    where w.status = 'open'
  loop
    v_local := p_now at time zone v_week.timezone;
    -- Desde el jueves (día 4 de la semana) a las 18:00 hasta que termina la semana.
    if v_local >= (v_week.start_date + 3)::timestamp + interval '18 hours'
       and v_local < (v_week.end_date + 1)::timestamp then
      perform public._notify(
        (select coalesce(array_agg(distinct m.user_id), '{}')
           from public.week_assignments a join public.members m on m.id = a.member_id
           where a.week_id = v_week.id and a.quota > 0 and a.self_done_count < a.quota
             and m.user_id is not null and m.removed_at is null
             and not exists (select 1 from public.member_week_modes mw where mw.member_id = m.id and mw.week_id = v_week.id and mw.mode = 'away')),
        'midweek_reminder', 'Te quedan tareas esta semana', 'Mirá lo que falta en CasitApp.',
        jsonb_build_object('route', '/home'), 'midweek:' || v_week.id);
    end if;
  end loop;
  select count(*) into v_after from public.notifications_outbox;
  return v_after - v_before;
end;
$$;

revoke execute on function
  public._notify(uuid[], text, text, text, jsonb, text), public._household_adult_users(uuid, uuid),
  public.queue_midweek_reminders(timestamptz)
  from public, anon, authenticated;

select cron.schedule('midweek_reminders', '5 * * * *', $cron$select public.queue_midweek_reminders()$cron$);
select cron.schedule('purge_notifications', '23 3 * * *',
  $cron$delete from public.notifications_outbox where created_at < now() - interval '14 days'$cron$);
