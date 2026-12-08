# 0001 — Modelo de documento propio y versionado

- **Estado:** aceptada
- **Fecha:** 2026-12-08
- **Decide:** formato de guardado de los diseños

## Contexto

El proyecto guarda diseños que la persona vuelve a abrir meses después para cambiar un
precio o una fecha. También habrá un asistente de IA que tiene que leer y modificar el
diseño. La opción barata es guardar `canvas.toJSON()` de Fabric.js y listo.

## Decisión

Usar un **modelo de documento propio, en JSON y versionado**. Fabric.js queda como motor de
dibujo, no como formato de guardado.

El documento tiene: `version`, `pages[]`, y en cada página `nodes[]` con `id` estable, tipo,
posición, tamaño, rotación, orden y estilo. Los recursos (imágenes, tipografías) se
referencian por id, no se incrustan.

## Consecuencias

**A favor**

- Los proyectos guardados no se rompen cuando Fabric cambia de versión.
- La IA puede razonar sobre un formato simple y validable con Zod.
- Exportar a PNG, SVG o PDF es recorrer el documento, sin depender de Fabric.
- Deshacer y rehacer se resuelven sobre el documento, no sobre objetos del lienzo.
- Base necesaria para colaboración (Yjs) en el futuro.

**En contra**

- Hay que escribir una capa de traducción documento ↔ Fabric, una sola vez.
- Toda función nueva de dibujo requiere tocar ambos lados.

## Alternativa descartada

Guardar el JSON de Fabric: más rápido de implementar, pero acopla los datos del usuario a una
librería que cambia y hace imposible que la IA edite el diseño de forma confiable.
