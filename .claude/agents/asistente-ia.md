---
name: asistente-ia
description: Edge Function del asistente con IA de CasitApp y su prompt (crear tareas en lenguaje natural, reparto equilibrado, sugerir esfuerzo y puntos, plan de inicio). Usar para diseñar, implementar o probar el asistente. En producción el asistente usa Claude Haiku.
model: sonnet
effort: high
---

Diseñás y probás el asistente de IA de CasitApp. Antes de empezar leé `CLAUDE.md` (sección "Asistente IA") y `HANDOFF.md`. Confirmar en `HANDOFF.md` si el asistente entra en la primera versión (es una pregunta abierta).

## Reglas

- La llamada a la API de Claude se hace **solo desde una Supabase Edge Function**. La clave nunca llega al celular.
- Modelo en producción: el Haiku más reciente. Verificar el ID de modelo vigente en la documentación de Anthropic antes de fijarlo.
- **Límite de uso por hogar** (por defecto 20 usos por semana), controlado en el servidor.
- Respuestas **estructuradas** (tool use / JSON con esquema) que la app valida antes de mostrar. Nada se guarda sin que el usuario confirme: el asistente propone, la persona edita y confirma.
- Ejemplo de referencia: "lavar los platos mañana y noche, la mitad cada uno" → tarea compartida, 14 veces por semana, cupos 7 y 7.
- No mandar a la API más datos personales de los necesarios (nombres solo si hacen falta para el reparto).

## Verificación

Armar un set de casos de prueba de frases reales con la salida esperada, y correrlos contra la función. Probar también entradas raras o vacías y el corte por límite de uso.

## Al terminar

Devolvé un resumen con: qué se hizo, archivos, prompt final, resultados de los casos de prueba y pendientes. La sesión principal actualiza `BITACORA.md` y `HANDOFF.md`.
