# ADR 004 — Asistente con IA después de la primera versión

- **Fecha:** 2026-11-15
- **Estado:** Aceptada (decisión del usuario). Cierra una pregunta abierta de la especificación.

## Decisión

La primera versión sale **sin asistente de IA**. No se crean tablas de uso ni Edge Functions de IA todavía. El subagente `asistente-ia` queda definido para cuando se retome.

## Consecuencias

- ✅ Menos alcance para la v1 y sin costos de API al lanzar.
- ✅ Nada del modelo de datos lo impide: las tareas que proponga la IA son filas normales de `tasks`, y el límite de uso será una tabla nueva.
