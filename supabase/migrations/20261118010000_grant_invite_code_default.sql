-- Migración 19: crear una invitación fallaba en la nube con "permission denied for function generate_invite_code".
-- La columna `invitations.code` toma su valor por defecto de esa función, y quien inserta necesita permiso de
-- ejecutarla. En la base local ese permiso salía de una configuración que daba permisos de más; en los proyectos
-- nuevos de la nube no. (`supabase/config.toml` ahora tiene `auto_expose_new_tables = false` para que la base
-- local se comporte igual y estos errores se vean en los tests.)

grant execute on function public.generate_invite_code() to authenticated;
