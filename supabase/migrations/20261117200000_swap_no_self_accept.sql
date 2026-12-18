-- Migración 14: nadie acepta un intercambio que propuso.
-- Defecto encontrado en la revisión (2026-11-17): respond_swap solo pedía poder actuar por el destinatario,
-- y un adulto puede actuar por cualquier niño. Así un adulto le pasaba su tarea a un niño y aceptaba él mismo.
-- Ahora quien propuso no puede aceptar; sí puede retirar la propuesta (queda `cancelled`).

create or replace function public.respond_swap(p_swap_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_swap public.task_swaps;
  v_from public.week_assignments;
  v_to public.week_assignments;
  v_week public.weeks;
  v_me uuid;
begin
  select * into v_swap from public.task_swaps where id = p_swap_id for update;
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into v_from from public.week_assignments where id = v_swap.from_assignment_id for update;
  select * into v_to from public.week_assignments where id = v_swap.to_assignment_id for update;
  select * into v_week from public.weeks where id = v_swap.week_id;
  v_me := public.current_member_in(v_week.household_id);
  -- Responde el destinatario (o un adulto por un niño). Quien propuso solo puede retirar su propuesta:
  -- si no, un adulto podría pasarle una tarea a un niño y aceptarla él mismo "en nombre del niño".
  if not (public.can_act_as(v_to.member_id) or (v_me is not null and v_me = v_swap.proposed_by)) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_accept and v_me = v_swap.proposed_by then
    raise exception 'No podés aceptar un intercambio que propusiste vos' using errcode = '42501';
  end if;
  if v_swap.status <> 'pending' or v_week.status <> 'open' then
    raise exception 'El intercambio ya no está pendiente' using errcode = '55000';
  end if;

  if p_accept then
    -- Se cruzan los dueños (en dos pasos por el índice único (semana, tarea, miembro)).
    update public.week_assignments set member_id = v_from.member_id where id = v_to.id;
    update public.week_assignments set member_id = v_to.member_id where id = v_from.id;
    update public.task_swaps set status = 'cancelled'
      where status = 'pending' and id <> v_swap.id
        and (from_assignment_id in (v_from.id, v_to.id) or to_assignment_id in (v_from.id, v_to.id));
  end if;
  update public.task_swaps set
    status = case
      when p_accept then 'accepted'::public.swap_status
      when v_me = v_swap.proposed_by then 'cancelled'::public.swap_status
      else 'rejected'::public.swap_status
    end,
    responded_by = public.current_member_in(v_week.household_id)
  where id = v_swap.id;
end;
$$;
