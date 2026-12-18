-- Migración 5: puntos (ledger append-only, saldos, rachas). Solo lectura para los clientes:
-- las escrituras las hacen funciones internas (migraciones 6 a 8). Ver ADR 003.

create table public.point_ledger (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  week_id uuid references public.weeks (id) on delete set null,
  kind public.ledger_kind not null,
  raw_amount integer not null,
  applied_amount integer not null,
  reference_id uuid,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
create index point_ledger_member_idx on public.point_ledger (member_id, created_at desc);
create index point_ledger_household_idx on public.point_ledger (household_id);
create index point_ledger_week_idx on public.point_ledger (week_id);

create table public.member_balances (
  member_id uuid primary key references public.members (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.member_streaks (
  member_id uuid primary key references public.members (id) on delete cascade,
  current_weeks smallint not null default 0 check (current_weeks >= 0),
  best_weeks smallint not null default 0 check (best_weeks >= 0),
  last_counted_week_id uuid references public.weeks (id) on delete set null
);

-- El ledger es append-only: una corrección es un movimiento `adjustment` nuevo. Los borrados en
-- cascada (al eliminar un hogar o miembro) corren a profundidad de trigger > 1 y se permiten.
create function public.point_ledger_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  if pg_trigger_depth() < 2 then
    raise exception 'point_ledger es append-only' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger point_ledger_append_only
  before update or delete on public.point_ledger
  for each row execute function public.point_ledger_append_only();

-- Todo miembro nuevo nace con saldo 0 y racha 0.
create function public.members_init_points()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.member_balances (member_id) values (new.id) on conflict do nothing;
  insert into public.member_streaks (member_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger members_init_points
  after insert on public.members
  for each row execute function public.members_init_points();

insert into public.member_balances (member_id) select id from public.members on conflict do nothing;
insert into public.member_streaks (member_id) select id from public.members on conflict do nothing;

alter table public.point_ledger enable row level security;
alter table public.member_balances enable row level security;
alter table public.member_streaks enable row level security;

revoke all on public.point_ledger, public.member_balances, public.member_streaks from anon, authenticated;
grant select on public.point_ledger, public.member_balances, public.member_streaks to authenticated;

create policy point_ledger_select on public.point_ledger for select to authenticated
  using (public.is_member_of(household_id));
create policy member_balances_select on public.member_balances for select to authenticated
  using (public.is_member_of(public.household_of_member(member_id)));
create policy member_streaks_select on public.member_streaks for select to authenticated
  using (public.is_member_of(public.household_of_member(member_id)));
