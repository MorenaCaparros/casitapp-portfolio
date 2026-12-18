# Arquitectura — CasitApp

Resumen técnico de cómo está armada la app. El producto está en la [especificación](https://claude.ai/artifact/NGokSeN8192jpYgKUQ8rRS) y resumido en `CLAUDE.md`. El modelo de datos está en [`modelo-de-datos.md`](modelo-de-datos.md) y las decisiones en [`decisiones/`](decisiones/).

## Piezas

```
┌──────────────────────────── Celular (Expo / React Native) ────────────────────────────┐
│  src/app (Expo Router)  →  src/features/*  →  TanStack Query  →  supabase-js           │
│  Zustand: perfil activo ("¿Quién está usando?"), preferencias                          │
└───────────────┬───────────────────────────────────────────────────────────┬────────────┘
                │ lecturas: SELECT con RLS                                   │ Realtime
                │ escrituras sensibles: RPC (funciones security definer)     │ (cambios en vivo)
┌───────────────▼───────────────────────── Supabase ────────────────────────▼────────────┐
│  Auth (email, Google, Apple)                                                           │
│  Postgres: tablas con RLS + funciones plpgsql (motor de puntos, revisión, canjes)      │
│  pg_cron: cada hora → generar semanas nuevas y cerrar las vencidas (por zona horaria)  │
│  Edge Functions: solo lo que no puede ir en SQL (más adelante: proxy de la IA)         │
└────────────────────────────────────────────────────────────────────────────────────────┘
Firebase (Analytics + Crashlytics) y RevenueCat: etapa 7, requieren development build.
```

## Reglas de diseño

1. **El servidor es la fuente de verdad de los puntos.** La app nunca calcula ni escribe puntos, saldos, rachas o estados de revisión: llama a una RPC y muestra el resultado. Ver [ADR 001](decisiones/001-motor-de-puntos-en-sql.md).
2. **Lecturas por RLS, escrituras sensibles por RPC.** Las tablas se leen directo desde la app (RLS limita al propio hogar). Lo que tiene reglas (revisar, canjear, intercambiar, tomar libres, generar o cerrar semana) va por funciones `security definer` que verifican rol y estado. Lo trivial y propio (por ejemplo, marcar una tarea como hecha para mí) puede ser un `update` con policy.
3. **Idempotencia.** Cierre semanal, acreditación de puntos y acciones encoladas offline se pueden repetir sin efecto doble (claves únicas en `point_ledger`, id de cliente en la cola).
4. **Snapshots semanales.** Al generar la semana se copian puntos y prioridad de cada tarea a la asignación; editar una tarea a mitad de semana no cambia lo ya comprometido.
5. **Zona horaria del hogar.** Todos los cortes (inicio de semana, aviso del domingo, plazo del lunes 23:59) se calculan en `households.timezone`.
6. **Mínimo de datos personales.** Nombres y avatares solo dentro del hogar; nada personal en analítica; fotos solo en el celular.

## Estructura de carpetas

```
src/
  app/                    Rutas de Expo Router (solo pantallas y _layout)
    (auth)/               login, registro, unirse con código        [etapa 3]
    (app)/                pestañas de adultos y adolescentes        [etapas 3–5]
    (kid)/                modo niño: pocas pantallas, íconos grandes [etapa 4–5]
  components/             UI reutilizable (botones, avatar, fila de tarea con contador…)
  features/<feature>/     household, members, tasks, review, rewards, availability…
                          cada uno con sus hooks de datos (useQuery/useMutation) y componentes propios
  lib/                    supabase.ts, queryClient.ts, i18n.ts
  stores/                 Zustand
  i18n/locales/es.json    textos (español primero)
  types/database.ts       generado: `npm run db:types`
supabase/
  config.toml             Supabase local
  migrations/             una migración por cambio, nunca se edita una aplicada
  tests/                  pgTAP (`npm run db:test`)
  seed.sql                datos de desarrollo
  functions/              Edge Functions (más adelante)
docs/                     arquitectura, modelo de datos, decisiones, planes por etapa
```

## Convenciones

- TypeScript estricto. Código en inglés; textos de la app en español vía i18next (nada de strings sueltos en componentes).
- Instalar paquetes con `npx expo install <paquete>` (elige versiones compatibles con el SDK).
- SQL: tablas y columnas en inglés, `snake_case`, plural (`week_assignments`). Enums de Postgres para estados.
- Antes de dar algo por terminado: `npm run typecheck`, `npm run lint`, `npm test` (y `npm run db:test` si se tocó la base).
- Formato con Prettier (`npm run format`). Fin de línea LF (`.gitattributes`).

## Entornos

| Entorno          | Base                                    | Cuándo                                                         |
| ---------------- | --------------------------------------- | -------------------------------------------------------------- |
| Local            | Supabase en Docker (`npm run db:start`) | Desarrollo diario y tests de RLS/motor                         |
| Remoto de prueba | Proyecto gratis en Supabase             | Cuando haya que probar en celulares reales con varias personas |
| Producción       | Proyecto de Supabase aparte             | Publicación                                                    |

Variables públicas en `.env` (ver `.env.example`). Nada secreto con prefijo `EXPO_PUBLIC_`: todo lo que lo lleva queda dentro de la app.

## Versiones base (al 2026-11-16)

Expo SDK 58 · React Native 0.88 · React 19.3 · Expo Router 58 · TypeScript 6 · NativeWind 4.2.7 (Tailwind 3) · TanStack Query 5 · Zustand 5 · supabase-js 2 · i18next 27 · Jest 30 + jest-expo · RNTL 14 (`render` es async: `await render(...)`) · Supabase CLI 3 · Postgres 17.

NativeWind 4.2.7 declara soporte hasta el SDK 57. En el SDK 58 compila y pasa `expo-doctor`; si aparece algún problema visual, la alternativa es NativeWind 5 (Tailwind 4) cuando salga estable.
