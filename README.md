# CasitApp

**App gratuita para Android y iPhone donde parejas y familias se reparten las tareas de la casa, ganan puntos y los canjean por vales.**
*Free Android and iOS app where couples and families share household chores, earn points and trade them for rewards.* · [English below](#english)

![Expo](https://img.shields.io/badge/Expo-React%20Native-000020?logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ECF8E?logo=supabase&logoColor=white)
![Tests](https://img.shields.io/badge/tests-Jest%20%2B%20pgTAP-success)

> Versión pública para portfolio. No incluye los archivos de configuración de Firebase, la bitácora de trabajo ni datos de usuarios. Estado: **en desarrollo**.

---

## Qué resuelve

Repartir las tareas de la casa suele terminar en "yo hago más que vos". CasitApp lo ordena sin volverse una planilla: cada tarea vale puntos según el esfuerzo, la semana se cierra con un "Todo OK" salvo que algo haya estado mal, y los puntos se canjean por vales que el propio hogar define (elegir la peli, un desayuno en la cama).

Funciona para parejas y para familias: los chicos usan **perfiles con PIN** dentro del celular o la tablet de un adulto, con una interfaz de íconos grandes, y los adolescentes pueden tener cuenta propia si los padres la habilitan.

## Lo técnico que vale la pena mirar

**El servidor es la fuente de verdad de los puntos.** La app nunca calcula ni escribe puntos, saldos o rachas: llama a funciones `plpgsql` (`security definer`) que verifican rol y estado. El motor de puntos vive en SQL y está cubierto con **pgTAP**. → [ADR 001](docs/decisiones/001-motor-de-puntos-en-sql.md)

**Lecturas por RLS, escrituras sensibles por RPC.** Cada hogar solo ve lo suyo por Row Level Security; revisar, canjear o cerrar la semana pasa por funciones con validaciones.

**Idempotencia y offline.** Las acciones se encolan sin conexión (TanStack Query + MMKV) con un id de cliente, y el cierre semanal y la acreditación de puntos se pueden repetir sin duplicar nada (ledger con claves únicas). → [ADR 003](docs/decisiones/003-ledger-con-monto-aplicado.md)

**Tareas programadas en la base.** `pg_cron` genera las semanas nuevas y cierra las vencidas cada hora, respetando la zona horaria de cada hogar. Notificaciones push con una outbox y una Edge Function.

**Desarrollo con IA, con barandas.** El proyecto se construye con Claude Code usando subagentes especializados ([`.claude/agents`](.claude/agents): base de datos y RLS, motor de puntos, offline, seguridad, tests…) y **hooks** propios ([`.claude/hooks`](.claude/hooks)) que:
- bloquean secretos en el código, la `service_role` en la app, `git push --force` y editar migraciones ya commiteadas;
- formatean cada archivo y avisan si una tabla nueva no tiene RLS o una función no fija `search_path`;
- corren typecheck y lint al terminar cada respuesta.

Los hooks tienen sus propios tests (`npm run test:hooks`). Reglas de trabajo en [`CLAUDE.md`](CLAUDE.md) y [`AGENTS.md`](AGENTS.md) (mencionan una bitácora y un handoff que no se incluyen en esta versión).

## Stack

| Capa | Tecnología |
|---|---|
| App | React Native, Expo (Expo Router), TypeScript estricto, NativeWind |
| Estado y datos | TanStack Query, MMKV (offline), Zustand |
| Backend | Supabase: Postgres, RLS, funciones plpgsql, pg_cron, Realtime, Edge Functions |
| Auth | Email, Google y Apple |
| Servicios | Firebase Analytics y Crashlytics (sin datos personales), RevenueCat (contribución voluntaria), push |
| Calidad | Jest (40 archivos de tests), pgTAP (25 archivos de tests de base), typecheck, ESLint, Prettier |
| CI/CD | GitHub Actions, EAS Build |

27 migraciones en [`supabase/migrations`](supabase/migrations). Modelo de datos en [`docs/modelo-de-datos.md`](docs/modelo-de-datos.md), arquitectura en [`docs/arquitectura.md`](docs/arquitectura.md).

## Correrlo

```bash
npm install
cp .env.example .env        # URL y anon key de Supabase
npm run db:start            # Supabase local (Docker)
npm run db:reset            # migraciones + datos de ejemplo
npm start
```

Tests: `npm test` (Jest) y `npm run db:test` (pgTAP). Para builds nativos hacen falta tus propios `firebase/google-services.json` y `firebase/GoogleService-Info.plist`.

## Decisiones de diseño

- [001 · Motor de puntos en SQL con pgTAP](docs/decisiones/001-motor-de-puntos-en-sql.md)
- [002 · Niños como perfiles con PIN; adolescentes con cuenta opcional](docs/decisiones/002-ninos-perfiles-y-adolescentes-con-cuenta.md)
- [003 · Ledger de puntos con monto aplicado](docs/decisiones/003-ledger-con-monto-aplicado.md)
- [004 · Asistente con IA después de la primera versión](docs/decisiones/004-asistente-ia-despues-de-v1.md)

---

<a id="english"></a>

## English

**CasitApp** is a free Android and iOS app where couples and families split household chores, earn points based on effort, and trade them for rewards the household defines. Kids use PIN-protected profiles on a parent's phone or a shared tablet; teens can have their own account if parents allow it. Status: **in development**.

**Engineering highlights**

- **The server owns the points.** The app never computes or writes points, balances or streaks; it calls `plpgsql` functions that check role and state. The points engine lives in SQL and is tested with **pgTAP**.
- **Reads through RLS, sensitive writes through RPCs**, so each household only sees its own data.
- **Offline-first and idempotent**: actions are queued offline with a client id, and weekly closing and point crediting can safely run twice (ledger with unique keys).
- **Scheduled jobs in the database**: `pg_cron` opens and closes weeks every hour in each household's time zone; push notifications go through an outbox and an Edge Function.
- **AI-assisted development with guardrails**: built with Claude Code using specialized subagents and custom **hooks** that block secrets and unsafe git operations, flag tables without RLS, and run typecheck and lint after every response. The hooks have their own tests.

**Stack.** React Native, Expo, TypeScript, NativeWind, TanStack Query, MMKV, Zustand, Supabase (Postgres, RLS, plpgsql, pg_cron, Realtime, Edge Functions), Google/Apple sign-in, Firebase Analytics and Crashlytics, RevenueCat, Jest, pgTAP, GitHub Actions, EAS.

Documentation and code comments are in Spanish; code identifiers are in English.

---

Hecho por **Morena Caparrós** · [Portfolio](https://morenacaparros.github.io) · [LinkedIn](https://www.linkedin.com/in/morenacaparros/) · [GitHub](https://github.com/MorenaCaparros)
