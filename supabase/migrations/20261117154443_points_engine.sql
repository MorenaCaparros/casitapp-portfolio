-- Migración 6: motor de puntos (ADR 001, ADR 003).
--
-- Decisiones de reglas (también en BITACORA.md):
--  * Redondeo: cada línea (asignación) se redondea a entero, mitades hacia arriba (2,5 -> 3).
--  * Orden: sumas -> restas -> bonus. El bonus solo existe en semana perfecta (sin restas) y se calcula
--    sobre los puntos ganados en la semana.
--  * Semana perfecta = hay al menos una tarea comprometida y todas Completas. Semana sin compromisos:
--    racha en pausa. "A medio hacer" o "Incompleta" cortan la racha aunque la resta esté desactivada.
--  * Ocupado y ausente: suman si hacen, no restan, racha en pausa y sin bonus (ocupado con todo completo
--    tampoco da bonus: decisión 1 de la etapa 2). Ausente se trata igual que ocupado para los puntos.

-- ---------------------------------------------------------------------------
-- compute_member_week: cálculo PURO (sin tablas). Entrada y salida en jsonb.
--   p_lines: [{id, points, quota, completed, half, priority}]
--   p_tiers: [{weeks, bonus_pct}]
--   p_mode : null = normal.
-- Salida: {lines:[{id,gain,penalty}], gain_total, penalty_total, perfect, paused,
--          streak_after, bonus_pct, bonus}
-- ---------------------------------------------------------------------------
create function public.compute_member_week(
  p_lines jsonb,
  p_half_pct integer,
  p_penalty_enabled boolean,
  p_incomplete_pct integer,
  p_priority_pct integer,
  p_mode public.availability_mode,
  p_streak_before integer,
  p_tiers jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_line jsonb;
  v_out jsonb := '[]'::jsonb;
  v_q integer;
  v_c integer;
  v_h integer;
  v_i integer;
  v_pts integer;
  v_prio boolean;
  v_gain integer;
  v_pen integer;
  v_gain_total integer := 0;
  v_pen_total integer := 0;
  v_count integer := 0;
  v_all_complete boolean := true;
  v_paused boolean;
  v_streak integer := coalesce(p_streak_before, 0);
  v_bonus_pct integer := 0;
  v_bonus integer := 0;
  v_perfect boolean;
begin
  for v_line in select value from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_q := (v_line ->> 'quota')::integer;
    continue when v_q is null or v_q <= 0;
    v_c := coalesce((v_line ->> 'completed')::integer, v_q);
    v_h := coalesce((v_line ->> 'half')::integer, 0);
    v_pts := coalesce((v_line ->> 'points')::integer, 0);
    v_prio := coalesce((v_line ->> 'priority')::boolean, false);
    if v_c < 0 or v_h < 0 or v_c + v_h > v_q then
      raise exception 'Contadores inválidos en la línea %', v_line ->> 'id' using errcode = '22023';
    end if;
    v_i := v_q - v_c - v_h;

    v_gain := round(v_c * v_pts + v_h * v_pts * p_half_pct / 100.0)::integer;
    v_pen := 0;
    if p_penalty_enabled and p_mode is null then
      v_pen := round(v_i * v_pts * (case when v_prio then p_priority_pct else p_incomplete_pct end) / 100.0)::integer;
    end if;

    v_count := v_count + 1;
    v_all_complete := v_all_complete and v_i = 0 and v_h = 0;
    v_gain_total := v_gain_total + v_gain;
    v_pen_total := v_pen_total + v_pen;
    v_out := v_out || jsonb_build_array(jsonb_build_object('id', v_line -> 'id', 'gain', v_gain, 'penalty', v_pen));
  end loop;

  v_paused := p_mode is not null or v_count = 0;
  v_perfect := not v_paused and v_all_complete;

  if not v_paused then
    if v_perfect then
      v_streak := v_streak + 1;
      -- Tramo más alto alcanzado; el último tramo es el tope.
      select t.bonus_pct into v_bonus_pct
        from jsonb_to_recordset(coalesce(p_tiers, '[]'::jsonb)) as t(weeks integer, bonus_pct integer)
        where t.weeks <= v_streak
        order by t.weeks desc
        limit 1;
      v_bonus_pct := coalesce(v_bonus_pct, 0);
      v_bonus := round(v_gain_total * v_bonus_pct / 100.0)::integer;
    else
      v_streak := 0;
    end if;
  end if;

  return jsonb_build_object(
    'lines', v_out,
    'gain_total', v_gain_total,
    'penalty_total', v_pen_total,
    'perfect', v_perfect,
    'paused', v_paused,
    'streak_after', v_streak,
    'bonus_pct', v_bonus_pct,
    'bonus', v_bonus
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- apply_ledger_entry: único camino para mover puntos. Idempotente por idempotency_key y con
-- saldo mínimo 0 (las restas se cortan en 0; un canje que no alcanza se rechaza).
-- Devuelve el monto realmente aplicado.
-- ---------------------------------------------------------------------------
create function public.apply_ledger_entry(
  p_household_id uuid,
  p_member_id uuid,
  p_week_id uuid,
  p_kind public.ledger_kind,
  p_raw_amount integer,
  p_reference_id uuid,
  p_idempotency_key text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
  v_applied integer;
  v_existing integer;
begin
  -- Bloquear el saldo serializa los movimientos de ese miembro.
  select b.balance into v_balance
    from public.member_balances b
    join public.members m on m.id = b.member_id
    where b.member_id = p_member_id and m.household_id = p_household_id
    for update of b;
  if not found then
    raise exception 'Miembro inexistente en el hogar' using errcode = '22023';
  end if;

  select l.applied_amount into v_existing from public.point_ledger l where l.idempotency_key = p_idempotency_key;
  if found then
    return v_existing;
  end if;

  if p_kind = 'redemption' and v_balance + p_raw_amount < 0 then
    raise exception 'Saldo insuficiente' using errcode = '23514';
  end if;
  v_applied := case when p_raw_amount >= 0 then p_raw_amount else greatest(p_raw_amount, -v_balance) end;

  insert into public.point_ledger
    (household_id, member_id, week_id, kind, raw_amount, applied_amount, reference_id, idempotency_key)
  values
    (p_household_id, p_member_id, p_week_id, p_kind, p_raw_amount, v_applied, p_reference_id, p_idempotency_key);
  update public.member_balances set balance = balance + v_applied, updated_at = now() where member_id = p_member_id;
  return v_applied;
end;
$$;

-- ---------------------------------------------------------------------------
-- finalize_review: núcleo compartido por confirm_review (validador) y el cierre automático.
-- Idempotente: si la revisión ya no está pendiente no hace nada.
-- ---------------------------------------------------------------------------
create function public.finalize_review(
  p_review_id uuid,
  p_reviewer_id uuid,
  p_exceptions jsonb,
  p_status public.review_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.week_reviews;
  v_week public.weeks;
  v_rules public.household_rules;
  v_exc jsonb;
  v_lines jsonb;
  v_tiers jsonb;
  v_mode public.availability_mode;
  v_streak public.member_streaks;
  v_calc jsonb;
  v_line jsonb;
  v_bonus integer;
begin
  select * into v_review from public.week_reviews where id = p_review_id for update;
  if not found then
    raise exception 'Revisión inexistente' using errcode = '22023';
  end if;
  if v_review.status <> 'pending' then
    return;
  end if;

  select * into v_week from public.weeks where id = v_review.week_id for update;
  if v_week.status <> 'in_review' then
    raise exception 'La semana no está en revisión' using errcode = '55000';
  end if;

  -- Excepciones del validador (por defecto la semana es "Todo OK").
  for v_exc in select value from jsonb_array_elements(coalesce(p_exceptions, '[]'::jsonb)) loop
    update public.week_assignments a set
      completed_times = coalesce((v_exc ->> 'completed')::smallint, a.completed_times),
      half_done_times = coalesce((v_exc ->> 'half')::smallint, a.half_done_times),
      review_comment = coalesce(v_exc ->> 'comment', a.review_comment)
    where a.id = (v_exc ->> 'assignment_id')::uuid
      and a.week_id = v_review.week_id
      and a.member_id = v_review.member_id;
    if not found then
      raise exception 'La asignación % no pertenece a esta revisión', v_exc ->> 'assignment_id' using errcode = '22023';
    end if;
  end loop;

  select * into v_rules from public.household_rules where household_id = v_week.household_id;
  select coalesce(jsonb_agg(jsonb_build_object('weeks', t.weeks, 'bonus_pct', t.bonus_pct)), '[]'::jsonb)
    into v_tiers from public.streak_bonus_tiers t where t.household_id = v_week.household_id;
  select m.mode into v_mode from public.member_week_modes m
    where m.member_id = v_review.member_id and m.week_id = v_review.week_id;
  select * into v_streak from public.member_streaks where member_id = v_review.member_id for update;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'points', a.points_snapshot, 'quota', a.quota,
      'completed', a.completed_times, 'half', a.half_done_times, 'priority', a.priority_snapshot)), '[]'::jsonb)
    into v_lines from public.week_assignments a
    where a.week_id = v_review.week_id and a.member_id = v_review.member_id;

  v_calc := public.compute_member_week(
    v_lines, v_rules.half_done_pct, v_rules.penalty_enabled, v_rules.incomplete_pct,
    v_rules.priority_incomplete_pct, v_mode, v_streak.current_weeks, v_tiers);

  -- Sumas primero, restas después, bonus al final (ADR 003).
  for v_line in select value from jsonb_array_elements(v_calc -> 'lines') loop
    if (v_line ->> 'gain')::integer > 0 then
      perform public.apply_ledger_entry(v_week.household_id, v_review.member_id, v_week.id, 'task',
        (v_line ->> 'gain')::integer, (v_line ->> 'id')::uuid,
        'review:' || p_review_id || ':task:' || (v_line ->> 'id'));
    end if;
  end loop;
  for v_line in select value from jsonb_array_elements(v_calc -> 'lines') loop
    if (v_line ->> 'penalty')::integer > 0 then
      perform public.apply_ledger_entry(v_week.household_id, v_review.member_id, v_week.id, 'penalty',
        -(v_line ->> 'penalty')::integer, (v_line ->> 'id')::uuid,
        'review:' || p_review_id || ':penalty:' || (v_line ->> 'id'));
    end if;
  end loop;
  v_bonus := (v_calc ->> 'bonus')::integer;
  if v_bonus > 0 then
    perform public.apply_ledger_entry(v_week.household_id, v_review.member_id, v_week.id, 'streak_bonus',
      v_bonus, p_review_id, 'review:' || p_review_id || ':bonus');
  end if;

  if not (v_calc ->> 'paused')::boolean then
    update public.member_streaks set
      current_weeks = (v_calc ->> 'streak_after')::smallint,
      best_weeks = greatest(best_weeks, (v_calc ->> 'streak_after')::smallint),
      last_counted_week_id = v_week.id
    where member_id = v_review.member_id;
  end if;

  update public.week_reviews
    set status = p_status, reviewed_by = p_reviewer_id, confirmed_at = now()
    where id = p_review_id;

  -- Cuando no quedan revisiones pendientes, la semana se cierra.
  if not exists (select 1 from public.week_reviews r where r.week_id = v_week.id and r.status = 'pending') then
    update public.weeks set
      status = 'closed',
      closed_at = now(),
      closed_reason = case when exists (
        select 1 from public.week_reviews r where r.week_id = v_week.id and r.status = 'confirmed'
      ) then 'review'::public.week_close_reason else 'auto'::public.week_close_reason end
    where id = v_week.id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- confirm_review (RPC): solo el validador asignado de la persona revisada.
--   p_exceptions: [{assignment_id, completed?, half?, comment?}]
-- ---------------------------------------------------------------------------
create function public.confirm_review(p_review_id uuid, p_exceptions jsonb default '[]'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.week_reviews;
  v_household_id uuid;
begin
  select * into v_review from public.week_reviews where id = p_review_id;
  if not found or not public.is_validator_of(v_review.member_id) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_review.status <> 'pending' then
    raise exception 'La revisión ya fue confirmada' using errcode = '55000';
  end if;
  v_household_id := public.household_of_week(v_review.week_id);
  perform public.finalize_review(p_review_id, public.current_member_in(v_household_id), p_exceptions, 'confirmed');
end;
$$;

revoke execute on function
  public.compute_member_week(jsonb, integer, boolean, integer, integer, public.availability_mode, integer, jsonb),
  public.apply_ledger_entry(uuid, uuid, uuid, public.ledger_kind, integer, uuid, text),
  public.finalize_review(uuid, uuid, jsonb, public.review_status),
  public.confirm_review(uuid, jsonb)
  from public, anon, authenticated;
-- Solo confirm_review es API pública.
grant execute on function public.confirm_review(uuid, jsonb) to authenticated;
