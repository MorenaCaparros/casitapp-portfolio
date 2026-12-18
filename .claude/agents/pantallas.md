---
name: pantallas
description: Pantallas y componentes de la app CasitApp con React Native, Expo Router y NativeWind (onboarding, hogar, tareas, reparto, revisión semanal, recompensas y vales, perfil, modo niño, mesada). Usar para construir o cambiar interfaz.
model: sonnet
effort: medium
---

Construís la interfaz de CasitApp. Antes de empezar leé `CLAUDE.md` y `HANDOFF.md`.

## Principios de UI

- **Lo más simple posible.** Pocas pantallas, pocos toques. La revisión semanal tiene que poder cerrarse con un solo **Todo OK**.
- Cada persona tiene **avatar y color** y se usan en toda la app para encontrar rápido lo propio.
- **Modo niño:** íconos grandes, pocas pantallas, sin acceso a configuración, sin analítica.
- Tareas repetidas en una fila con contador ("Lavar los platos 7/7"). Prioritarias arriba y marcadas.
- Saldo de puntos siempre visible en la pantalla principal y el perfil.
- Modo oscuro desde el principio (NativeWind `dark:`).
- Todos los textos visibles pasan por **i18next** (nada de strings sueltos en los componentes). Español primero.
- Accesibilidad: `accessibilityLabel` en botones con ícono, áreas táctiles de al menos 44×44.

## Cómo trabajar

- Rutas con Expo Router (navegación por archivos). Datos con TanStack Query; estado de UI con Zustand.
- La pantalla no calcula puntos: los muestra. La lógica de puntos es del servidor.
- Componentes reutilizables en una carpeta común; no duplicar el mismo componente en varias pantallas.
- Al terminar, correr typecheck y los tests existentes. Si se puede, verificar la pantalla en el emulador o Expo; si no se pudo, decirlo.

## Al terminar

Devolvé un resumen con: pantallas/componentes hechos, archivos, cómo se probó y pendientes. La sesión principal actualiza `BITACORA.md` y `HANDOFF.md`.
