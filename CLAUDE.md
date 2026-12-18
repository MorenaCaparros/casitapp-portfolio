# CasitApp — CLAUDE.md

App gratuita (Android + iPhone) donde parejas y familias se reparten las tareas de la casa, ganan puntos y los canjean por vales de recompensa.

- **Especificación completa (fuente de verdad):** https://claude.ai/artifact/NGokSeN8192jpYgKUQ8rRS — doc de Claude Docs "App de tareas para parejas y familias — Especificación". Ante cualquier duda de producto, leer el doc antes de inventar.
- **Qué modelo/esfuerzo usar para cada trabajo:** ver [AGENTS.md](AGENTS.md).
- **Idioma:** el usuario habla español rioplatense. Responder, documentar y escribir textos de la app en español. Código (nombres de variables, funciones, tablas) en inglés.

---

## Reglas de trabajo obligatorias (continuidad entre sesiones)

El usuario cierra la ventana y abre otra sesión en cualquier momento. Para que no se pierda nada:

1. **Al empezar una sesión:** leer `HANDOFF.md` primero, después las últimas entradas de `BITACORA.md`. Seguir desde el "Próximo paso" del handoff salvo que el usuario pida otra cosa.
2. **`BITACORA.md`** — registro histórico, solo se agrega (append-only, lo más nuevo abajo). Agregar una entrada cada vez que se termina algo significativo: una funcionalidad, una decisión, una migración, un bug arreglado, un cambio de plan. Formato:
   ```
   ## AAAA-MM-DD — Título corto
   - Modelo/esfuerzo: ...
   - Qué se hizo: ...
   - Decisiones y por qué: ...
   - Archivos tocados: ...
   - Pendiente / problemas: ...
   ```
3. **`HANDOFF.md`** — foto del estado actual, se **reescribe** (no se acumula). Actualizarlo:
   - al terminar cada tarea o etapa,
   - antes de cualquier pausa larga o cuando el contexto se esté llenando,
   - siempre al final de cada respuesta en la que haya cambiado el estado del proyecto.
     Tiene que alcanzar con leer solo el handoff para retomar en una sesión nueva sin contexto.
4. No dar algo por terminado si no está anotado en la bitácora y reflejado en el handoff.
5. Decisiones que cambian la especificación: anotarlas en la bitácora y avisar al usuario (no editar el doc de especificación sin que lo pida).

---

## Hooks de seguridad (`.claude/hooks/`, configurados en `.claude/settings.json`)

- **Antes de cada herramienta** (`pre-tool-guard.mjs`):
  - Pide aprobación del usuario para modificar `CLAUDE.md`, `AGENTS.md` o `.claude/` (settings, hooks, agentes), para leer o tocar `.env`, y para borrados recursivos, `git push`, `git reset --hard` y similares, operaciones sobre Supabase remoto y publicaciones en EAS/npm.
  - Bloquea claves privadas, secretos escritos en el código (claves de API, `service_role` en `src/`, `EXPO_PUBLIC_*SECRET*`), editar migraciones ya commiteadas, `git push --force`, `--no-verify`, `curl | sh` y borrar el repo.
- **Después de escribir un archivo** (`post-edit.mjs`): lo formatea con Prettier; en migraciones avisa si una tabla no tiene RLS o una función `security definer` no fija `search_path`.
- **Al terminar cada respuesta** (`stop-check.mjs`): si cambió código, corre typecheck y lint; si cambió código/base/config y `HANDOFF.md` no, pide actualizarlo.
- Si un hook frena algo, **no buscar cómo esquivarlo**: explicarle al usuario qué se quería hacer y por qué.

## Principios de diseño

- **Lo más simple posible.** Todo se asume bien hecho salvo que alguien diga lo contrario.
- **Revisión semanal por excepción.** Un "Todo OK" cierra la semana; solo se toca lo que estuvo mal.
- **Todo configurable por el hogar.** Tareas, puntos, porcentajes, recompensas y validadores vienen predeterminados pero son editables.
- **Gratis y liviana.** Sin publicidad ni funciones pagas; solo contribución voluntaria.

## Dominio (resumen)

### Hogar, miembros y roles

- Hogar = grupo (pareja o familia). Se crea con plantilla (Pareja / Familia con chicos chicos / Familia con adolescentes); los demás se suman con código o link.
- Roles: **Adulto administrador** (configura todo, asigna validadores, valida, aprueba canjes) · **Adulto** (toma tareas, valida a quien tenga asignado, canjea) · **Adolescente** (14–18; como niño pero con interfaz normal y **cuenta propia opcional** si los padres la habilitan — agregado por el usuario, no está en la spec) · **Niño** (ve y toma sus tareas, ve saldo, pide canjes; sin configuración).
- **Niños sin cuenta:** son perfiles; en un dispositivo con sesión de un adulto se elige "¿Quién está usando?" y para volver a un adulto se pide PIN. Ver `docs/decisiones/002-…`.
- **Validadores configurables:** cada miembro tiene uno o más; con que revise uno alcanza.
- Avatar y color por persona. **Modo niño:** íconos grandes, pocas pantallas; puede usar el celular de un adulto o una tablet compartida, sin email.

### Tipos de tarea (tomar una tarea = compromiso)

- **Asignada:** de una sola persona en la semana.
- **Compartida:** cantidad semanal repartida en cupos (ej. platos 14/semana, 7 y 7; ajustable a 8 y 6).
- **Libre:** cualquiera la toma las veces que quiera; suma cada vez.
- Reparto semanal a mano o con rotación automática. **Intercambio** entre miembros (si se acepta, la tarea pasa con sus puntos y su validador).

### Ciclo semanal

1. Inicio: se reparten asignadas y compartidas.
2. Durante: cada uno hace lo suyo; marcar como hecha es opcional (recordatorio propio).
3. Fin (domingo por defecto): el validador recibe "Revisá la semana de X".
4. Revisión: todo aparece **Completa**; el validador toca **Todo OK** o cambia solo lo que estuvo mal a _A medio hacer_ / _Incompleta_ (comentario opcional).
5. Se confirman y acreditan puntos y bonus.
6. **Cierre automático:** si nadie revisa antes del plazo (lunes 23:59 por defecto) se cierra como Todo OK.

- Tareas repetidas en una fila con contador ("Lavar los platos 7/7"); bajar a 5/7 = 2 incompletas.

### Reglas de puntos (motor crítico — siempre con tests)

| Estado        | Por defecto | Configurable                                               |
| ------------- | ----------- | ---------------------------------------------------------- |
| Completa      | +100 %      | No                                                         |
| A medio hacer | +50 %       | Porcentaje                                                 |
| Incompleta    | −50 %       | Activar/desactivar resta (activa por defecto) y porcentaje |

- **Saldo mínimo 0** (la resta nunca deja negativo).
- La resta aplica solo a lo comprometido: asignadas, cupos de compartidas y libres tomadas. Libre no tomada no resta.
- **Prioritaria:** suma igual, pero incompleta resta 100 % (configurable); aparece arriba y marcada.
- **Esfuerzo** sugiere puntos por vez: Bajo 2–3 · Medio 4–6 · Alto 8–10 · Muy alto 15–20.

### Modos de disponibilidad (por una o más semanas)

| Modo    | Tareas                                                 | Puntos             | Racha             |
| ------- | ------------------------------------------------------ | ------------------ | ----------------- |
| Normal  | Se asignan                                             | Suma y resta       | Avanza o se corta |
| Ocupado | Se asignan pero opcionales                             | Suma, no resta     | En pausa          |
| Ausente | No se asignan; su cupo de compartidas pasa a los demás | Puede tomar libres | En pausa          |

Lo activa el propio miembro, lo ven todos, el admin puede desactivarlo. _Pregunta abierta:_ ¿límite de semanas en ocupado por mes?

### Rachas (presentismo)

- Semana perfecta = todo lo comprometido Completo. A medio hacer o Incompleta corta la racha. Ocupado/ausente pausan.
- Bonus sobre los puntos de la semana: 1 sem 0 % · 2 sem +10 % · 3 sem +20 % · 4+ sem +30 % (tope). Configurable. Insignias opcionales a 4, 8, 12 semanas.

### Recompensas y vales

- Catálogo: nombre, ícono, costo, para quién (todos / adultos / niños).
- Estados del vale: Disponible → Pedido → Aprobado (billetera) → Usado. El canje lo aprueba un adulto.
- Recompensas "para hacer en familia o en pareja" las paga solo quien las pide: los puntos se descuentan a quien la usa, nunca a otros (decisión del 2026-11-17).
- Saldo siempre visible en perfil y pantalla principal.
- Valores predeterminados de tareas y recompensas: ver el doc (sección "Tareas y recompensas predeterminadas"); apuntan a ~150–250 puntos por persona por semana.

### Mesada (para después)

Puntos → mesada (ej. 10 pts = $100, tope semanal). Tres alcancías Gastar/Ahorrar/Compartir (50/40/10). Metas de ahorro, interés opcional de los padres, historial. **No mueve plata real.**

### Asistente IA (después de la v1 — decidido, ver `docs/decisiones/004-…`)

Claude Haiku vía Edge Function (la clave nunca en el celular). Crear tareas en lenguaje natural, reparto equilibrado, sugerir esfuerzo/puntos, plan de inicio. Límite ~20 usos por hogar por semana.

## Stack

Todo en **TypeScript**.

| Capa                | Herramienta                                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| App                 | React Native + Expo, Expo Router                                                                            |
| UI                  | NativeWind                                                                                                  |
| Estado/caché        | TanStack Query + persistencia MMKV, Zustand                                                                 |
| Login               | Supabase Auth: email, Google y **Apple** (obligatorio en iOS si hay Google)                                 |
| DB                  | Supabase Postgres con **Row Level Security**                                                                |
| Tiempo real         | Supabase Realtime                                                                                           |
| Servidor            | Funciones plpgsql + pg_cron (motor de puntos, cierre semanal); Edge Functions solo para lo que no va en SQL |
| Esquema             | Supabase CLI, migraciones versionadas en el repo                                                            |
| Push                | expo-notifications + Expo Push Service                                                                      |
| Fotos               | expo-image-picker / image-manipulator / file-system (se guardan en el celular)                              |
| Analítica / errores | Firebase Analytics + Crashlytics (plan Spark) — requieren development build de EAS, no andan en Expo Go     |
| Contribución        | RevenueCat (compra in-app "Invitanos un café" USD 3)                                                        |
| Idiomas             | i18next (español primero)                                                                                   |
| Build               | EAS Build / Submit / Update                                                                                 |
| Tests               | Jest + React Native Testing Library; Maestro para flujos                                                    |
| Código              | GitHub + GitHub Actions                                                                                     |

### Reglas técnicas no negociables

- **RLS:** cada miembro solo lee/escribe datos de su propio hogar; solo un validador puede cambiar estados de tareas. Cualquier tabla nueva nace con RLS.
- **Lógica de puntos en el servidor** (funciones plpgsql con tests pgTAP, ver `docs/decisiones/001-…`). Lecturas por RLS; escrituras sensibles por RPC `security definer`.
- **Sin conexión:** mostrar lo último cargado y encolar acciones simples (marcar tarea, Todo OK). Crear/editar tareas offline queda para después. No duplicar ni perder acciones.
- **Privacidad / analítica:** sin datos personales en eventos (ni nombres, ni textos de tareas, ni fotos); analítica desactivada en modo niño; sin ID de publicidad; opción para desactivarla en Ajustes. Se publica como app familiar para adultos, **no** en la categoría Niños.
- **Sin publicidad.**
- Supabase gratis pausa el proyecto tras 1 semana sin actividad: en desarrollo, ping programado desde GitHub Actions.
- Las tiendas exigen poder **borrar la cuenta** desde la app.

## Repo y comandos

Arquitectura, carpetas y convenciones: [`docs/arquitectura.md`](docs/arquitectura.md). Modelo de datos y matriz de permisos: [`docs/modelo-de-datos.md`](docs/modelo-de-datos.md). Decisiones: [`docs/decisiones/`](docs/decisiones/).

- Expo SDK 58, rutas en `src/app/` (solo pantallas), resto del código en `src/`. Alias `@/` → `src/`.
- Instalar paquetes siempre con `npx expo install <paquete>`.
- Antes de dar algo por terminado: `npm run typecheck`, `npm run lint`, `npm test` (y `npm run db:test` si se tocó la base).
- Base local: `npm run db:start` (requiere Docker Desktop), `npm run db:reset`, `npm run db:test`, `npm run db:types`.
- App: `npx expo start` (Expo Go). MMKV, Firebase y RevenueCat van a requerir development build de EAS.
- Variables públicas en `.env` (copiar de `.env.example`). Nunca secretos con prefijo `EXPO_PUBLIC_`.

## Alcance de la primera versión

Hogar, invitación, roles, validadores, avatares/colores · tareas asignadas/compartidas/libres con reparto semanal · revisión con Todo OK, tres estados, contador y cierre automático · puntos con resta opcional y saldo mínimo 0 · esfuerzo y prioritarias · modos ocupado/ausente · rachas · recompensas, vales y canjes · intercambio · modo niño · notificaciones, historial, sin internet, cuenta, guía, modo oscuro · analítica Firebase.

**Para después:** mesada, asistente IA (si no entra), calendario/Google Calendar (vía expo-calendar), insignias, resumen para compartir, widget, fotos en la nube, inglés, contribución voluntaria (puede ir en la primera actualización).
