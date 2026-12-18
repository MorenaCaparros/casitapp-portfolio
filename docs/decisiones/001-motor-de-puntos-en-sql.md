# ADR 001 — Motor de puntos en SQL (plpgsql) con pgTAP

- **Fecha:** 2026-11-15
- **Estado:** Aceptada (decisión del usuario)

## Contexto

El cálculo de puntos (estados, restas, prioritarias, contadores, modos, rachas, bonus, saldo mínimo 0) y el cierre semanal automático tienen muchos casos borde y no pueden duplicar ni perder puntos. Había dos opciones: funciones en Postgres, o lógica en TypeScript ejecutada en una Edge Function.

## Decisión

El motor vive en **Postgres como funciones plpgsql**, con tests en **pgTAP** (`npm run db:test`). **pg_cron** llama directo a `close_due_weeks()` cada hora.

## Consecuencias

- ✅ Todo el cierre ocurre en una transacción: o se acredita todo o nada. La idempotencia sale con restricciones únicas (`point_ledger.idempotency_key`).
- ✅ Menos piezas: no hace falta pg_net ni una Edge Function para el cierre, ni compartir código entre Expo y Deno.
- ✅ Las reglas quedan junto a los datos y a las policies RLS.
- ⚠️ plpgsql es más difícil de leer: el cálculo se separa en una función pura `compute_member_week(...)` que recibe datos y devuelve resultados, para testearla aislada.
- ⚠️ Si la app necesita mostrar una vista previa ("si queda incompleta perdés X"), se calcula en el cliente solo como estimación visual; el valor real siempre lo da el servidor.
