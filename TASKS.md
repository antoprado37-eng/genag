# TASKS.md

Estados: `pendiente` · `en curso` · `hecho`.

## Hecho — Etapa 0

- [x] Instalar Git en la PC de desarrollo.
- [x] Elegir ubicación del proyecto fuera de OneDrive (evitar sincronizar `node_modules`).
- [x] Andamiaje: Vite + React + TypeScript + Tailwind v4.
- [x] Pantalla de inicio con tamaños predefinidos (Instagram, flyer A4, menú, etc.).
- [x] Esqueleto del editor con barra superior, herramientas, lienzo y panel.
- [x] Documentación base (README, PROJECT, ARCHITECTURE, ROADMAP, AGENTS, SECURITY).
- [x] ADRs 1 a 4.

## Pendiente — Etapa 1

- [ ] Definir el esquema del documento (`Document`, `Page`, `Node`, `Style`) con Zod.
- [ ] Escribir las migraciones de versión del documento (v0 → v1).
- [ ] Bus de comandos: `apply(command)`, `undo()`, `redo()`, historial acotado.
- [ ] Catálogo de comandos: `addNode`, `removeNode`, `moveNode`, `resizeNode`,
      `rotateNode`, `reorderNode`, `setText`, `setStyle`.
- [ ] Adaptador Fabric.js: dibujar el documento y reflejar cambios.
- [ ] Selección, arrastre, redimensión y rotación con puntero y con tacto.
- [ ] Panel de texto: tipografías, tamaño, color, alineación, interlineado.
- [ ] Guardado local en IndexedDB con autoguardado y recuperación al recargar.
- [ ] Exportación a PNG (con fondo y transparente), JPG y WebP.

## Pendiente — producto

- [ ] Elegir nombre definitivo y verificar que la marca esté libre.
- [ ] Crear el repositorio en GitHub y subir la Etapa 0.
- [ ] Configurar CI mínima (build) en GitHub Actions.
- [ ] Definir las 3 primeras plantillas del rubro.

## Notas

- No agregar tareas sin criterio de aceptación.
- Una tarea por rama y por PR.
