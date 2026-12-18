# ADR 003 — Ledger de puntos con monto aplicado (saldo mínimo 0)

- **Fecha:** 2026-11-15
- **Estado:** Propuesta (se confirma al implementar la etapa 2)

## Contexto

El saldo nunca baja de 0. Si el ledger guardara solo el monto "teórico" de cada resta, la suma del ledger no coincidiría con el saldo cuando una resta se corta en 0.

## Decisión

- `point_ledger` es **append-only** y guarda `raw_amount` (lo que dicen las reglas) y `applied_amount` (lo que realmente movió el saldo).
- Saldo = suma de `applied_amount`. `member_balances` es una caché escrita en la misma transacción, con `check (balance >= 0)`.
- Cada movimiento lleva un `idempotency_key` único (por ejemplo `review:<review_id>:task:<assignment_id>`) para que repetir un cierre no acredite dos veces.
- Orden dentro de una revisión: primero las sumas, después las restas, después el bonus. En una semana perfecta no hay restas, así que el bonus de racha es simplemente `% × puntos de la semana`.
- Los canjes se descuentan **al aprobar** (no al pedir). Al aprobar se vuelve a verificar el saldo.

## Consecuencias

- ✅ El historial explica exactamente cada cambio de saldo.
- ✅ Recalcular un saldo es una suma.
- ⚠️ Nunca se hace `update` ni `delete` de filas del ledger: una corrección es un movimiento `adjustment` nuevo.
