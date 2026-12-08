# 0004 — App única en lugar de monorepo con pnpm

- **Estado:** aceptada (desvío consciente del análisis técnico)
- **Fecha:** 2026-12-08
- **Decide:** estructura del repositorio

## Contexto

El análisis técnico recomienda un monorepo con espacios de trabajo de pnpm y cuatro
paquetes (`document`, `editor-core`, `commands`, `export`) más la app y el Worker. Es la
estructura correcta para un equipo.

La realidad de este proyecto es distinta:

- La PC de desarrollo tiene un i3 de 2010 y 5,8 GB de RAM, con menos de 1 GB libre en uso
  normal.
- No hay pnpm instalado; sí hay npm.
- Programa una sola persona, con IA, desde el celular o desde esa PC.
- Todavía no hay Worker, ni paquetes, ni tests que justifiquen separar.

## Decisión

Arrancar con **una sola aplicación** (Vite + React) y **npm**. Cuando aparezca el Worker y
el código compartido duela de verdad, se migra a workspaces.

Para no cerrar esa puerta:

- `src/lib/` contiene lógica sin React (formatos, y más adelante el documento y los
  comandos). Nada de React ahí dentro.
- El futuro paquete `document` se puede extraer moviendo `src/lib/document/` tal cual.
- La instalación de dependencias pesadas se hace en la nube si la PC no alcanza.

## Consecuencias

**A favor**

- Menos procesos y menos memoria: `npm run dev` levanta un solo servidor.
- Un `npm install` en vez de tres; menos tiempo de espera en una PC lenta.
- Menos archivos de configuración para mantener.

**En contra / riesgo**

- Cuando se agregue el Worker va a haber código duplicado de tipos hasta que se extraiga.
- Si no se respeta la separación de `src/lib/`, la migración a paquetes va a costar más.

## Cuándo se revisa

Al empezar la Etapa 2 (cuentas y nube), que es cuando nace el Worker.
