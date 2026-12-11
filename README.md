# Estudio

Editor de diseño gráfico para emprendedores. Flyers, menús, invitaciones y publicaciones
pensados primero para el celular, con asistente en castellano.

> **Nombre provisorio.** Antes de comprar un dominio hay que verificar que la marca esté
> libre. No usar "Canva" ni "CapCut" en el producto, la publicidad ni los textos.

## Estado

**Etapa 1 — Núcleo del editor (funcionando).** Ya se puede elegir un tamaño, agregar texto,
formas e imágenes, mover/redimensionar/rotar, editar tipografía y color, ordenar capas,
deshacer y rehacer, y descargar PNG, JPG o WebP. El lienzo tiene zoom con pellizco y paneo.
Cada diseño se guarda solo en el dispositivo (IndexedDB), aparece en **Tus proyectos** y se
puede volver a abrir, renombrar o borrar. Todavía no hay cuentas, nube, plantillas ni IA.

Falta para cerrar la etapa: probar el zoom con pellizco en un celular real y selección
múltiple. Ver `TASKS.md`.

## Requisitos

- Node.js 20 o superior (probado con 24)
- npm 10 o superior

## Comandos

```bash
npm install      # instalar dependencias
npm run dev      # servidor de desarrollo en http://localhost:5173
npm run build    # verificar tipos y generar la versión de producción en dist/
npm run preview  # servir dist/ para probar el build
npm run typecheck # solo verificar tipos
npm test          # pruebas del documento, comandos e historial
```

`npm run dev` escucha en toda la red local (`host: true`), así que podés abrir la app desde
el celular con `http://IP-DE-TU-PC:5173` estando en la misma Wi-Fi.

## Estructura

```
src/
├── App.tsx              # inicio ↔ editor (el editor carga Fabric en diferido)
├── main.tsx
├── styles.css           # Tailwind v4 + tokens de color
├── components/
│   ├── Home.tsx         # pantalla de inicio: presets y proyectos
│   └── editor/
│       ├── Editor.tsx           # estado de la etapa, atajos y autoguardado
│       ├── CanvasStage.tsx      # monta Fabric y lo conecta al documento
│       ├── TopBar.tsx           # deshacer/rehacer y descarga
│       ├── ToolRail.tsx         # herramientas (texto, elementos, subir, capas)
│       ├── InsertPanel.tsx      # inserción, carga de imágenes y capas
│       ├── PropertiesPanel.tsx  # posición, tamaño, estilo y texto
│       └── ui.tsx               # controles chicos reutilizables
└── lib/
    ├── formats.ts               # tamaños predefinidos y utilidades de escala
    ├── assets/image.ts          # valida y achica imágenes al importarlas
    ├── document/
    │   ├── schema.ts            # modelo Zod: documento, página y nodos
    │   └── factory.ts           # creación de documentos y nodos
    ├── editor/
    │   ├── commands.ts          # comandos y su inverso
    │   ├── history.ts           # historial acotado para deshacer/rehacer
    │   ├── engine.ts            # adaptador Fabric (dibujo ↔ comandos)
    │   └── store.ts             # estado global (Zustand)
    ├── export/download.ts       # PNG, JPG y WebP con tope de resolución
    └── storage/local.ts         # IndexedDB: guardar, leer y borrar
docs/
├── analisis-tecnico.pdf # análisis original (24 páginas)
├── analisis-tecnico.txt # mismo texto, extraído para buscar rápido
├── costos.md            # resumen de costos y riesgos
└── decisions/           # una decisión de arquitectura por archivo (ADR)
```

## Regla de costo cero

No se contrata ningún plan pago antes de cobrar. Los servicios se usan en plan gratuito y
pasar a pago requiere aprobación explícita del dueño. Ver `ROADMAP.md` y `docs/costos.md`.
