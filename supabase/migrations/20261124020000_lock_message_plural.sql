-- Migración 25: el mensaje de "falta que…" sirve para una o varias personas ("Falta que estén al día: Fer, Mica").
create or replace function public._lock_message(p_reason text, p_who text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_reason
    when 'tasks_today' then 'Todavía faltan tareas de hoy'
    when 'tasks_week' then 'Todavía faltan tareas de la semana'
    when 'reviewed' then 'Primero hay que revisar tu semana'
    when 'others' then 'Falta que estén al día: ' || coalesce(p_who, 'el resto')
    when 'limit_day' then 'Ya se usó hoy'
    when 'limit_week' then 'Ya se usó esta semana'
    when 'limit_month' then 'Ya se usó este mes'
    else 'Todavía no se puede pedir' end;
$$;
