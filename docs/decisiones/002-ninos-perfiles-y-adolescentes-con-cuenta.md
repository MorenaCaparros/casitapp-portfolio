# ADR 002 — Niños como perfiles con PIN; adolescentes con cuenta opcional

- **Fecha:** 2026-11-15
- **Estado:** Aceptada (decisión del usuario). **Amplía la especificación**: agrega el rol adolescente.

## Contexto

La especificación pide que un niño sin celular use el de un adulto o una tablet compartida, sin email. El usuario agregó que los adolescentes de 14 a 18 años deberían poder tener cuenta propia si los padres lo permiten.

## Decisión

- Cuatro roles: `admin`, `adult`, `teen`, `child`.
- **Niños (`child`)**: perfiles **sin cuenta** (`members.user_id` null). En un dispositivo con la sesión de un adulto del hogar se elige "¿Quién está usando?". Al elegir un niño, la app pasa a **modo niño**. Para volver a un perfil adulto se pide el **PIN** de ese adulto.
- Las acciones de un niño se hacen con la sesión del adulto más un `acting_member_id` del niño; cada RPC verifica que la sesión sea de un `admin`/`adult` del mismo hogar y que el perfil sea `child`.
- **Adolescentes (`teen`)**: pueden ser perfil sin cuenta (como un niño) o tener **cuenta propia**. Un admin genera una invitación de rol `teen`, o una que "reclama" el perfil existente (`target_member_id`), y el adolescente entra con su email/Google/Apple. Se puede desactivar por hogar (`household_rules.allow_teen_accounts`).
- Los adolescentes usan la interfaz normal (no modo niño), sin acceso a configuración, y no aprueban canjes.

## Consecuencias

- ✅ Chicos chicos usan la app sin email ni celular.
- ✅ Adolescentes con celular no dependen del de los padres.
- ⚠️ El PIN es un candado de interfaz, no de seguridad del servidor: protege que un chico no entre a la parte de adultos en un dispositivo compartido. Se guarda hasheado, con límite de intentos.
- ⚠️ La analítica se apaga para `child` y `teen` (menores). _A confirmar con el usuario._
- ⚠️ Pendiente de definir: si un adolescente puede ser validador (la especificación permite que "los chicos" validen a un adulto).
