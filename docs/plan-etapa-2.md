# Plan de la etapa 2 — Esquema, RLS y motor de puntos

> **Estado: ✅ hecha (2026-11-17)** con Sonnet 5.5. Ver `BITACORA.md` y la sección final de `modelo-de-datos.md`. Se agregó la migración 9 `account_deletion` y el seed (`supabase/seed.sql`) usa los valores de la especificación.

**Quién:** sesión principal con Opus 5.5, delegando en `db-rls` (xhigh) y `motor-puntos` (high). Ver `AGENTS.md`.
**Requisito:** Docker Desktop andando y `npm run db:start` levantando Supabase local.
**Contrato:** [`modelo-de-datos.md`](modelo-de-datos.md).

## Orden de migraciones

Cada paso es una migración nueva (`npx supabase migration new <nombre>`) con sus tests pgTAP en `supabase/tests/`. No se pasa al siguiente sin `npm run db:reset && npm run db:test` en verde.

| #   | Migración              | Contenido                                                                                                                                                                                                  | Agente                |
| --- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 1   | `extensions_and_enums` | `pg_cron`, `pgtap` (solo tests), `pgcrypto`; todos los enums                                                                                                                                               | db-rls                |
| 2   | `households_members`   | `households`, `household_rules`, `streak_bonus_tiers`, `members`, `member_validators`, `member_pins`, `invitations` + funciones de pertenencia (`is_member_of`, `member_role_in`, `is_validator_of`) + RLS | db-rls                |
| 3   | `household_rpc`        | `create_household`, `accept_invitation`, `set_pin`, `verify_pin`, `remove_member`                                                                                                                          | db-rls                |
| 4   | `tasks_weeks`          | `tasks`, `task_participants`, `weeks`, `member_week_modes`, `week_assignments`, `task_swaps`, `week_reviews` + RLS                                                                                         | db-rls                |
| 5   | `points_tables`        | `point_ledger`, `member_balances`, `member_streaks` + RLS (solo lectura)                                                                                                                                   | db-rls                |
| 6   | `points_engine`        | `compute_member_week` (pura), `apply_ledger_entry`, `confirm_review`                                                                                                                                       | motor-puntos          |
| 7   | `week_lifecycle`       | `generate_week` (rotación, cupos, ausentes, snapshots), `take_free_task`, `propose_swap`/`respond_swap`, `set_availability`, `close_due_weeks` + job de pg_cron                                            | motor-puntos          |
| 8   | `rewards_vouchers`     | `rewards`, `vouchers`, `voucher_contributions` + RLS + RPC de canje                                                                                                                                        | db-rls + motor-puntos |
| 9   | `seed`                 | `seed.sql`: un hogar de prueba con adultos, adolescente y niño; tareas y recompensas predeterminadas de la especificación                                                                                  | textos (Haiku)        |

Al final: `npm run db:types` para generar `src/types/database.ts` y commitearlo.

## Tests mínimos

- **RLS (por tabla):** miembro de otro hogar no ve nada · anónimo no ve nada · `adult`/`teen`/`child` no pueden editar configuración · nadie escribe `point_ledger`/`member_balances` directo · solo el validador confirma una revisión · nadie lee `member_pins`.
- **Motor:** todos los casos listados en `.claude/agents/motor-puntos.md` (saldo que quedaría negativo, prioritaria incompleta, contador parcial, ocupado, ausente con cupo redistribuido, racha que se corta, pausa y tope, resta desactivada, porcentajes personalizados, cierre automático, cierre corrido dos veces).
- **Ciclo:** generar semana dos veces no duplica · intercambio aceptado mueve dueño y validador · canje sin saldo suficiente se rechaza al aprobar.

## Preguntas para el usuario (resolver al arrancar la etapa 2)

1. Semana en **modo ocupado** con todo completo: ¿da bonus al nivel de racha actual o no da bonus? (Propuesta: no da bonus; la racha queda en pausa.)
2. **Modo ausente activado a mitad de semana:** ¿se le sacan las tareas que le quedan y se reparten, o solo aplica desde la semana siguiente? (Propuesta: desde la semana siguiente; para la semana en curso se usa modo ocupado.)
3. Recompensas **"solo niños"**: ¿incluyen a los adolescentes? (Propuesta: sí, la audiencia es `minors`.)
4. ¿Un **adolescente puede ser validador**? (Propuesta: sí, si un admin lo asigna; la spec permite que "los chicos" validen a mamá.)
5. ¿Un adulto puede **aprobar su propio canje**? (Propuesta: no, salvo que sea el único adulto del hogar.)
6. **Analítica para adolescentes:** ¿apagada como para los niños? (Propuesta: sí, apagada para menores.)
7. Límite de semanas en **modo ocupado por mes**: ¿cuál por defecto? (Propuesta: sin límite, configurable por hogar.)
