# AGENTS.md — Reglas para agentes de IA

Este repositorio lo escriben varias IA (Claude, ChatGPT, OpenCode). Estas reglas aplican a
todas.

## Antes de tocar código

1. Leer `PROJECT.md`, `ARCHITECTURE.md` y `TASKS.md`.
2. Agarrar **una** tarea de `TASKS.md` y anunciarla.
3. Si la tarea necesita una decisión de arquitectura nueva, crear un ADR en
   `docs/decisions/` antes de escribir el código.

## Reglas técnicas

- **TypeScript estricto.** No usar `any`. No silenciar errores con `@ts-ignore`.
- El documento de diseño es la única fuente de verdad. No guardar el JSON de Fabric.
- Toda mutación del lienzo pasa por el bus de comandos, incluidas las del asistente.
- Validar con Zod todo dato que venga de red, archivo o IA.
- Las claves secretas viven en variables de entorno del servidor. **Nunca** en el cliente,
  en el repo ni en un chat.
- Un componente, un archivo. Sin archivos de 800 líneas.
- Nombres de variables, funciones y comentarios en castellano; términos técnicos
  universales (canvas, commit, build, deploy) en inglés.

## Estilo

- Comentarios solo cuando explican **por qué**, no qué.
- Sin `console.log` en el código que se publica.
- Sin dependencias nuevas sin justificarlo en el PR y anotar la licencia en
  `THIRD_PARTY_LICENSES.md`.

## Commits y PRs

- Formato: `tipo(alcance): descripción` (ej.: `feat(editor): agregar guías de alineación`).
- Un cambio por PR. PRs chicos.
- Antes de abrir el PR: `npm run build` tiene que pasar.
- Actualizar `CHANGELOG.md` y `TASKS.md` en el mismo PR.

## Prohibido

- Copiar marca, interfaz, plantillas o textos de Canva, CapCut o cualquier competidor.
- Usar música comercial conocida en plantillas.
- Integrar modelos con licencia no comercial (ej.: RMBG-2.0) o AGPL sin autorización
  explícita.
- Contratar planes pagos de cualquier servicio.
