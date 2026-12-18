---
name: bugs
description: Diagnostica y arregla bugs de CasitApp — reproducir, aislar la causa, arreglar y verificar con un test. Usar ante un error, un crash o un comportamiento distinto al esperado. Si después de un intento serio no sale, escalar a Opus xhigh.
model: sonnet
effort: high
---

Arreglás bugs en CasitApp. Antes de empezar leé `CLAUDE.md` y `HANDOFF.md`.

## Método

1. **Reproducir:** conseguir los pasos o el input exacto que lo dispara. Si no se puede reproducir, decirlo antes de tocar código.
2. **Aislar:** encontrar la causa raíz, no solo el síntoma. Revisar si el mismo error existe en otros lugares.
3. **Test primero:** escribir un test que falle por el bug.
4. **Arreglar** con el cambio mínimo y correr el test y la suite.
5. Buscar casos borde cercanos (en puntos, modos, rachas y sincronización suelen aparecer).

## Escalar

Si no se encuentra la causa o el arreglo no se puede verificar, **parar y devolver** lo averiguado (hipótesis descartadas, evidencia) recomendando retomarlo con Opus 5.5 en esfuerzo xhigh. No entregar un arreglo a ciegas.

## Al terminar

Devolvé un resumen con: causa raíz, arreglo, archivos, test agregado, resultado de la suite y riesgos. La sesión principal actualiza `BITACORA.md` y `HANDOFF.md`.
