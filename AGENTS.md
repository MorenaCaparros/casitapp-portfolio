# AGENTS.md — Qué modelo y esfuerzo usar para cada trabajo

Guía para Claude Code en CasitApp. Fuente: sección "Guía para agentes (Claude Code)" de la [especificación](https://claude.ai/artifact/NGokSeN8192jpYgKUQ8rRS).

**Regla general:** por defecto **Sonnet 5.5 en esfuerzo medium**. **Opus 5.5** se reserva para lo que es difícil de arreglar después (datos, seguridad, reglas de puntos). **Haiku 5.5** para lo mecánico.

Si la sesión actual no usa el modelo/esfuerzo recomendado para la tarea que se va a encarar, **avisarle al usuario al principio** con el comando para cambiarlo (ver abajo), y anotar en `BITACORA.md` con qué modelo se hizo cada cosa.

## Tabla de asignación

| Trabajo                                                                                                    | Modelo                                       | Esfuerzo                              | Por qué                                                    |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------- | ---------------------------------------------------------- |
| Plan inicial: estructura de carpetas, modelo de datos, orden de trabajo                                    | Opus 5.5                                     | high, en **modo plan**                | Las decisiones de arquitectura condicionan todo lo demás   |
| Esquema de Postgres, migraciones y Row Level Security                                                      | Opus 5.5                                     | **xhigh**                             | Un error acá expone datos de otros hogares                 |
| Motor de puntos: estados, restas, prioritarias, rachas, modos, cierre semanal con pg_cron                  | Opus 5.5                                     | high                                  | Muchos casos borde; tiene que salir con tests              |
| Caché sin conexión y cola de acciones                                                                      | Opus 5.5                                     | high                                  | Sincronizar mal duplica o pierde datos                     |
| Pantallas y componentes (onboarding, tareas, revisión, recompensas, mesada)                                | Sonnet 5.5                                   | medium                                | Alcance claro, el grueso del proyecto                      |
| Integraciones: Supabase Auth (Google y Apple), notificaciones, Firebase Analytics, Crashlytics, RevenueCat | Sonnet 5.5                                   | high                                  | Configuración con detalles que fallan fácil                |
| Edge Function del asistente IA y su prompt                                                                 | Sonnet 5.5                                   | high                                  | En producción usa Haiku; acá se diseña y se prueba         |
| Tests unitarios y flujos de Maestro                                                                        | Sonnet 5.5                                   | medium                                | Pruebas sobre código ya definido                           |
| Arreglar bugs                                                                                              | Sonnet 5.5                                   | high → si no sale, **Opus 5.5 xhigh** | Hay que verificar; aparecen casos borde                    |
| Textos, traducciones, datos iniciales de tareas y recompensas, renombres, ajustes de estilo                | Haiku 5.5                                    | low                                   | Mecánico y fácil de revisar                                |
| Revisión final de seguridad antes de publicar                                                              | Opus 5.5 (o Fable 5.2 si el plan lo incluye) | **max**                               | Encontrar problemas sin supervisión; vale el costo una vez |

## Subagentes del proyecto (`.claude/agents/`)

Cada uno trae su modelo y esfuerzo en el frontmatter. La sesión principal los delega según la tarea; también se pueden pedir por nombre ("usá el agente db-rls para…") o ver y editar con `/agents`.

| Subagente       | Modelo · esfuerzo             | Para qué                                                                |
| --------------- | ----------------------------- | ----------------------------------------------------------------------- |
| `db-rls`        | Opus · xhigh                  | Esquema, migraciones, Row Level Security                                |
| `motor-puntos`  | Opus · high                   | Estados, restas, prioritarias, rachas, modos, cierre semanal            |
| `offline-sync`  | Opus · high                   | Caché sin conexión y cola de acciones                                   |
| `pantallas`     | Sonnet · medium               | Pantallas y componentes                                                 |
| `integraciones` | Sonnet · high                 | Auth Google/Apple, push, Firebase, RevenueCat, EAS                      |
| `asistente-ia`  | Sonnet · high                 | Edge Function del asistente y su prompt                                 |
| `tests`         | Sonnet · medium               | Jest, RNTL y Maestro sobre código ya definido                           |
| `bugs`          | Sonnet · high                 | Reproducir, aislar, arreglar con test; si no sale, escalar a Opus xhigh |
| `textos`        | Haiku · low                   | Textos, traducciones, datos iniciales, renombres                        |
| `seguridad`     | Opus · max · **solo lectura** | Auditoría final antes de publicar                                       |

Los subagentes **no** escriben `BITACORA.md` ni `HANDOFF.md`: devuelven un resumen y la sesión principal lo vuelca (así no se pisan entre ellos). El plan inicial (etapa 1) se hace en la sesión principal en modo plan, no con subagente.

Los subagentes se cargan al abrir la sesión: si se agrega o edita uno, reabrir Claude Code o usar `/agents`.

## Orden de trabajo sugerido (etapas)

Una sesión por etapa (cambiar de modelo a mitad de una sesión larga obliga a releer toda la conversación sin caché).

| #   | Etapa                                                                | Modelo / esfuerzo                         |
| --- | -------------------------------------------------------------------- | ----------------------------------------- |
| 1   | Plan, estructura del repositorio y CLAUDE.md con resumen del doc     | Opus · high · modo plan                   |
| 2   | Esquema, migraciones, Row Level Security y motor de puntos con tests | Opus · xhigh (esquema/RLS), high (motor)  |
| 3   | Login, hogar e invitaciones                                          | Sonnet · high (auth) / medium (pantallas) |
| 4   | Tareas, reparto semanal y revisión con Todo OK                       | Sonnet · medium                           |
| 5   | Recompensas, vales, rachas y modos                                   | Sonnet · medium                           |
| 6   | Caché sin conexión                                                   | Opus · high                               |
| 7   | Notificaciones, analítica, Crashlytics y contribución                | Sonnet · high                             |
| 8   | Textos, traducciones y datos iniciales                               | Haiku · low                               |
| 9   | Revisión de seguridad, compilar con EAS y publicar                   | Opus o Fable · max                        |

El estado de avance de estas etapas se lleva en `HANDOFF.md`.

## Cómo configurarlo

- **Al abrir la sesión:** `claude --model opus --effort high` (alias: `opus`, `sonnet`, `haiku`, `fable`).
- **Durante la sesión:** `/model sonnet` cambia el modelo; `/effort medium` cambia el esfuerzo; `/effort status` muestra el actual. El nivel `max` solo dura esa sesión.
- **Para un solo mensaje difícil:** escribir `ultrathink` en el pedido.
- **Subagentes:** cada uno tiene su propio modelo y effort en su definición (`.claude/agents/*.md`, ver tabla de arriba).
- **Ojo:** cambiar de modelo a mitad de una sesión larga hace que el primer mensaje relea toda la conversación sin caché. Conviene una sesión por etapa y cerrar con el `HANDOFF.md` actualizado.

Referencia: Model configuration — Claude Code Docs.

## Reglas de Expo (vienen del template oficial, SDK 58)

- **Expo cambia en cada SDK: no confiar en lo que se recuerda.** Antes de tocar una API de Expo, EAS o React Native, mirar la versión de `expo` en `package.json` y leer la documentación de esa versión (`https://docs.expo.dev/versions/v58.0.0/`, índice en `https://docs.expo.dev/llms.txt`).
- Instalar con `npx expo install <paquete>` (nunca `npm install` directo para dependencias de la app); `npx expo install --fix` corrige versiones; `npx expo-doctor` diagnostica.
- Rutas con **Expo Router** en `src/app/`: cada archivo es una pantalla, `_layout.tsx` define navegadores. Nada que no sea ruta dentro de `src/app/`.
- `ios/` y `android/` se generan (Continuous Native Generation): no crearlos ni editarlos a mano; configurar en `app.json` y config plugins.
- Expo Go solo trae sus módulos nativos. Una librería con código nativo exige development build (`npx eas-cli@latest build --profile development`).
- Preferir módulos de Expo antes que librerías de terceros.
