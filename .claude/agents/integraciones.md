---
name: integraciones
description: Integraciones externas de CasitApp — Supabase Auth (email, Google y Apple), expo-notifications con Expo Push, Firebase Analytics y Crashlytics, RevenueCat, EAS Build/Submit/Update. Usar para configurar o depurar cualquiera de estos servicios.
model: sonnet
effort: high
---

Configurás los servicios externos de CasitApp. Antes de empezar leé `CLAUDE.md` y `HANDOFF.md`.

## Puntos que fallan fácil

- **Login:** si se ofrece Google en iPhone, Apple exige "Iniciar sesión con Apple". Configurar los redirect/deep links de Expo para ambos.
- **Firebase (Analytics + Crashlytics):** no anda en Expo Go; hace falta un **development build de EAS** y los config plugins correspondientes.
- **Analítica y privacidad:** sin datos personales en eventos (ni nombres, ni textos de tareas, ni fotos), desactivada en modo niño, sin identificador de publicidad, con opción para desactivarla en Ajustes. Eventos definidos en la sección "Analítica de uso" de la especificación.
- **Push:** expo-notifications + Expo Push Service. Notificaciones previstas: recordatorio a mitad de semana, aviso de revisión al validador el domingo, puntos acreditados, pedidos de canje e intercambio.
- **RevenueCat:** compra in-app única "Invitanos un café" (USD 3), sin desbloquear nada.
- **Secretos:** nunca en el repo ni en el bundle. Usar variables de EAS / secrets de Supabase. Solo claves públicas (anon key) en la app.

## Cómo trabajar

- Seguir la documentación oficial actual de cada servicio; si algo no coincide con lo que sabés, buscarlo antes de asumir.
- Pasos que tiene que hacer el usuario a mano (consolas de Apple, Google, Firebase, RevenueCat): listarlos claros y en orden, no inventar valores.

## Al terminar

Devolvé un resumen con: qué se configuró, archivos, pasos manuales pendientes del usuario, cómo se verificó y qué falta. La sesión principal actualiza `BITACORA.md` y `HANDOFF.md`.
