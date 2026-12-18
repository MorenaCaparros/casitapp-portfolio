# Modelo de datos — CasitApp

Diseño de la base (Supabase Postgres) para la primera versión. Se implementa en la etapa 2 con el subagente `db-rls` (esquema y RLS) y `motor-puntos` (funciones). Este documento es el contrato: si la implementación se aparta, se actualiza acá y se anota en `BITACORA.md`.

## Enums

| Enum                 | Valores                                                       |
| -------------------- | ------------------------------------------------------------- |
| `member_role`        | `admin`, `adult`, `teen`, `child`                             |
| `household_template` | `couple`, `family_young_kids`, `family_teens`                 |
| `task_kind`          | `assigned`, `shared`, `free`                                  |
| `task_effort`        | `low`, `medium`, `high`, `very_high`                          |
| `week_status`        | `open`, `in_review`, `closed`                                 |
| `week_close_reason`  | `review`, `auto`                                              |
| `availability_mode`  | `busy`, `away`                                                |
| `assignment_source`  | `assigned`, `shared_quota`, `free_taken`                      |
| `review_status`      | `pending`, `confirmed`, `auto_closed`                         |
| `swap_status`        | `pending`, `accepted`, `rejected`, `cancelled`                |
| `ledger_kind`        | `task`, `penalty`, `streak_bonus`, `redemption`, `adjustment` |
| `reward_audience`    | `all`, `adults`, `minors`                                     |
| `voucher_status`     | `requested`, `approved`, `rejected`, `used`, `cancelled`      |

## Tablas

### Hogar y miembros

**`households`**: `id`, `name`, `template`, `timezone` (IANA, ej. `America/Argentina/Buenos_Aires`), `week_start_dow` (1 = lunes), `review_dow` (7 = domingo), `review_deadline_offset` (intervalo desde el inicio del día de revisión; por defecto lunes 23:59 → `1 day 23:59`), `created_at`.

**`household_rules`** (1:1 con hogar): `half_done_pct` 50, `penalty_enabled` true, `incomplete_pct` 50, `priority_incomplete_pct` 100, `max_busy_weeks_per_month` (null = sin límite), `allow_teen_accounts` true.

**`streak_bonus_tiers`**: `household_id`, `weeks`, `bonus_pct`. Por defecto (1, 0), (2, 10), (3, 20), (4, 30). El último tramo es el tope.

**`members`**: `id`, `household_id`, `user_id` (nullable → `auth.users`), `display_name`, `role`, `avatar`, `color`, `birth_year` (opcional, para sugerir modo), `analytics_enabled`, `created_at`, `removed_at`.

- `child` → siempre `user_id` null (perfil sin cuenta).
- `teen` → `user_id` opcional: con cuenta propia si los padres la habilitan.
- `admin` / `adult` → siempre con `user_id`.
- Único `(household_id, user_id)`. En v1 una cuenta pertenece a **un solo hogar**.

**`member_pins`**: `member_id` (adultos), `pin_hash`, `failed_attempts`, `locked_until`. Sin policies de lectura para nadie; solo `verify_pin()` / `set_pin()`.

**`member_validators`**: `member_id`, `validator_member_id`. N:N. Con uno que revise alcanza.

**`invitations`**: `id`, `household_id`, `code` (aleatorio, ≥ 10 caracteres sin ambigüedad), `role` (`adult` o `teen`), `target_member_id` (opcional: para que un adolescente "reclame" su perfil existente), `created_by`, `expires_at` (por defecto 7 días), `max_uses`, `uses`.

### Tareas y semanas

**`tasks`**: `id`, `household_id`, `name`, `icon`, `effort`, `points_per_time`, `kind`, `weekly_quantity` (asignadas y compartidas), `is_priority`, `rotation_enabled`, `default_member_id` (asignadas sin rotación), `active`, `created_at`.

**`task_participants`**: `task_id`, `member_id`, `quota_override` (null = reparto en partes iguales). Quiénes entran en una compartida o en la rotación de una asignada.

**`weeks`**: `id`, `household_id`, `start_date`, `end_date`, `status`, `closed_reason`, `closed_at`. Único `(household_id, start_date)`.

**`member_week_modes`**: `member_id`, `week_id`, `mode`, `set_by`, `created_at`. Único `(member_id, week_id)`.

**`week_assignments`**: `id`, `week_id`, `task_id`, `member_id`, `source`, `quota` (veces comprometidas), `points_snapshot`, `priority_snapshot`, `self_done_count` (recordatorio propio, opcional), `completed_times` (por defecto = `quota`), `half_done_times` (por defecto 0), `review_comment`.

- Incompletas = `quota − completed_times − half_done_times` (check ≥ 0).
- Una libre tomada varias veces suma `quota` en la misma fila.

**`task_swaps`**: `id`, `week_id`, `from_assignment_id`, `to_assignment_id`, `proposed_by`, `responded_by`, `status`, `created_at`.

**`week_reviews`**: `id`, `week_id`, `member_id` (el revisado), `reviewed_by`, `status`, `confirmed_at`. Único `(week_id, member_id)`.

### Puntos

**`point_ledger`** (append-only): `id`, `household_id`, `member_id`, `week_id` (nullable), `kind`, `raw_amount`, `applied_amount`, `reference_id`, `idempotency_key` (único), `created_at`.

- `applied_amount` es lo que realmente movió el saldo (si una resta dejaría el saldo negativo, se aplica solo hasta 0). Saldo = suma de `applied_amount`. Ver [ADR 003](decisiones/003-ledger-con-monto-aplicado.md).

**`member_balances`**: `member_id`, `balance` (check ≥ 0), `updated_at`. Caché del saldo, escrita solo por funciones en la misma transacción que el ledger.

**`member_streaks`**: `member_id`, `current_weeks`, `best_weeks`, `last_counted_week_id`.

### Recompensas

**`rewards`**: `id`, `household_id`, `name`, `icon`, `cost`, `audience`, `is_shared`, `active`.

**`vouchers`**: `id`, `household_id`, `reward_id`, `requested_by`, `status`, `cost_snapshot`, `approved_by`, `approved_at`, `used_at`.

Los puntos los paga **solo quien pide el vale** (decisión 2026-11-17, migración 10): no hay tabla de contribuciones. `rewards.is_shared` es solo una etiqueta ("para hacer en familia").

### Fuera de la primera versión

Mesada y alcancías, uso del asistente IA, tokens de push (etapa 7), fotos en la nube, insignias.

## Matriz de permisos (base de las policies RLS)

"Miembro" = cualquier miembro activo del mismo hogar. Un niño actúa a través de la sesión de un adulto del hogar (ver [ADR 002](decisiones/002-ninos-perfiles-y-adolescentes-con-cuenta.md)).

| Acción                                                        | admin                | adult  | teen            | child  | Vía                     |
| ------------------------------------------------------------- | -------------------- | ------ | --------------- | ------ | ----------------------- |
| Ver hogar, miembros, tareas, semanas, saldos, vales           | ✅                   | ✅     | ✅              | ✅     | SELECT + RLS            |
| Editar hogar, reglas, tareas, recompensas, validadores, roles | ✅                   | ❌     | ❌              | ❌     | RLS                     |
| Crear perfiles de niño / invitar adultos o adolescentes       | ✅                   | ❌     | ❌              | ❌     | RLS / RPC               |
| Sacar a un miembro                                            | ✅                   | ❌     | ❌              | ❌     | RPC                     |
| Generar el reparto de la semana (o ajustarlo)                 | ✅                   | ❌     | ❌              | ❌     | RPC `generate_week`     |
| Tomar una libre                                               | ✅                   | ✅     | ✅              | ✅     | RPC `take_free_task`    |
| Marcar como hecha (recordatorio propio)                       | propio               | propio | propio          | propio | UPDATE con policy       |
| Proponer / responder intercambio                              | propio               | propio | propio          | propio | RPC                     |
| Activar modo ocupado/ausente                                  | propio               | propio | propio          | ❌*    | RPC                     |
| Desactivar el modo de otro                                    | ✅                   | ❌     | ❌              | ❌     | RPC                     |
| Revisar la semana de X                                        | si es validador de X | idem   | idem            | idem   | RPC `confirm_review`    |
| Pedir un canje                                                | ✅                   | ✅     | ✅              | ✅     | RPC `request_voucher`   |
| Aprobar / rechazar canje                                      | ✅                   | ✅     | ❌              | ❌     | RPC `approve_voucher`   |
| Marcar vale como usado                                        | ✅                   | ✅     | propio          | ❌     | RPC                     |
| Escribir puntos, saldos, rachas                               | ❌                   | ❌     | ❌              | ❌     | solo funciones internas |
| Borrar la propia cuenta / salir del hogar                     | ✅                   | ✅     | ✅ (con cuenta) | —      | RPC                     |

\* El modo de un niño lo activa un adulto.

## Funciones RPC (etapa 2)

| Función                                                                  | Qué hace                                                                                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `create_household(name, template, timezone)`                             | Crea hogar, reglas, tramos de racha y al creador como `admin`                                                |
| `accept_invitation(code)`                                                | Suma al usuario como `adult`/`teen` o le asigna el perfil `target_member_id`                                 |
| `set_pin(pin)` / `verify_pin(member_id, pin)`                            | PIN para volver de un perfil de niño a un adulto (límite de intentos)                                        |
| `generate_week(household_id, start_date)`                                | Crea la semana y sus asignaciones: rotación, cupos de compartidas, redistribución de ausentes, snapshots     |
| `take_free_task(task_id, times)`                                         | Agrega o suma `quota` a una libre tomada                                                                     |
| `propose_swap` / `respond_swap`                                          | Intercambio; al aceptar se intercambian los dueños                                                           |
| `set_availability(member_id, week_id, mode)`                             | Modo ocupado/ausente, respetando `max_busy_weeks_per_month`                                                  |
| `confirm_review(review_id, exceptions jsonb)`                            | Aplica excepciones (contadores, a medio hacer, comentario), calcula puntos, bonus, racha y escribe el ledger |
| `close_due_weeks()`                                                      | pg_cron cada hora: genera semanas que empiezan y cierra como Todo OK las revisiones vencidas. Idempotente    |
| `request_voucher` / `approve_voucher` / `reject_voucher` / `use_voucher` | Ciclo del vale; los puntos se descuentan al **aprobar**                                                      |
| `remove_member` / `delete_my_account`                                    | Baja de miembro y borrado de cuenta (exigido por las tiendas)                                                |

Funciones internas (no expuestas): `compute_member_week(...)` (cálculo puro de puntos de una semana, testeable con pgTAP), `apply_ledger_entry(...)`, `is_member_of(household_id)`, `member_role_in(household_id)`, `is_validator_of(member_id)`.

## Cambios respecto del diseño original (implementación de la etapa 2)

- `create_household(name, template, timezone, display_name)` y `accept_invitation(code, display_name)`: se agregó el nombre a mostrar (opcional; si falta se usa la parte local del email).
- `take_free_task(task_id, times, member_id)`: `member_id` es opcional; un adulto puede tomar una libre por un niño. Toma la semana abierta actual del hogar.
- `close_due_weeks(p_now)`: `p_now` es opcional (por defecto `now()`); existe para poder probar con fechas fijas.
- `generate_week` es **idempotente**: si la semana ya existe la devuelve sin tocarla. Se puede generar con anticipación.
- `set_availability(member_id, week_id, mode)`: `mode = null` vuelve a normal. Pasar a `away` reparte de inmediato las tareas y cupos de esa semana.
- Nuevas: `cancel_voucher(voucher_id)` (quien pidió, mientras está pedido) y `delete_my_account()` (migración 9).
- `confirm_review(review_id, exceptions)`: `exceptions = [{assignment_id, completed?, half?, comment?}]`. Exige que la semana esté `in_review`.
- Funciones internas no expuestas: `compute_member_week` (pura), `apply_ledger_entry`, `finalize_review`, `_generate_week`, `_redistribute_member`, `_voucher_reviewer`, `close_due_weeks`.
- Helpers expuestos a `authenticated` para las policies: `is_member_of`, `member_role_in`, `is_admin_of`, `current_member_in`, `household_of_member`, `household_of_task`, `household_of_week`, `is_validator_of`, `can_act_as`.
- `week_assignments.completed_times` lo completa un trigger con `quota` si no se informa (semana "Todo OK").
- `point_ledger` es append-only por trigger (se permite el borrado en cascada al eliminar un hogar).
- Permisos: todas las tablas parten sin privilegios para `anon` y `authenticated` y se concede por columna. El cliente nunca escribe `user_id`, `removed_at`, puntos, saldos, rachas ni estados de semana.
- `has_pin()` (migración 11): devuelve si el usuario actual ya tiene PIN. La app la usa antes de permitir el modo niño.
- Migración 12: `_generate_week` reparte las tareas asignadas con rotación desplazando el índice por la posición de la tarea (antes caían todas en la misma persona).
- Migración 13: `take_free_task(task_id, times, member_id, client_id)` y `request_voucher(reward_id, member_id, client_id)` aceptan un `client_id` (uuid del cliente) y son idempotentes; los resultados se guardan en `processed_client_actions` (sin acceso desde el cliente, limpieza diaria de ids de más de 30 días).
- Migración 16: `set_my_analytics(enabled)`. Migración 17: `push_tokens` y `notifications_outbox` (sin acceso desde el cliente), `register_push_token`, `unregister_push_token`, triggers de avisos y `queue_midweek_reminders` (cron horario).
- Migración 22: `review_member_now(member_id, week_id, exceptions)` (revisión anticipada) y `finalize_review(..., p_early)`; la persona ya revisada queda cerrada (`_member_week_settled`).
- Migración 23: `tasks.category` y `rewards.category` (listas fijas).
- Migración 24 (desbloqueos): `tasks.cadence` (`daily`/`weekly`) y `tasks.is_optional`; `week_assignments.optional_snapshot` / `cadence_snapshot` (los completa un trigger en cualquier insert); `rewards.unlock_requires` (`none`/`daily`/`weekly`), `unlock_scope` (`me`/`all`), `limit_period` (`day`/`week`/`month`, una vez por período); `household_rules.unlock_mode` (`marked`/`reviewed`/`off`). Motor: una opcional sin hacer no resta ni corta la racha, y "Todo OK"/cierre automático solo pagan lo que la persona marcó. RPC `reward_availability(member_id)` (motivo del candado por recompensa) y `request_voucher` rechaza con 55000. Internas: `_obligation_gap`, `_reward_lock`, `_lock_message`. Tareas diarias: a hoy se espera `floor(cuota × día de la semana / 7)`. Sin semana abierta, o con la persona ocupada/ausente o ya revisada, no hay obligaciones.
- Migración 25: mensaje plural de "falta que estén al día".

- **Migración 26 (publicación):** topes (puntos ≤ 1000, cantidades ≤ 100, costo ≤ 100000, plazo de revisión 0–7 días); `close_due_weeks` y `queue_midweek_reminders` aíslan cada hogar con su propio bloque de errores; `members.analytics_enabled` ya no se escribe directo (solo `set_my_analytics`).

- **Migración 27:** `delete_my_account` anonimiza el perfil que queda; no se borra una recompensa con vales `requested`/`approved`; topes de largo (avatar, color, íconos), de filas por hogar (tareas 300, recompensas 200, miembros 60, invitaciones 500) y de 5 tokens de push por cuenta con formato de Expo.
