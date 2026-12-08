# Estudio

Editor de diseño gráfico para emprendedores. Flyers, menús, invitaciones y publicaciones
pensados primero para el celular, con asistente en castellano.

> **Nombre provisorio.** Antes de comprar un dominio hay que verificar que la marca esté
> libre. No usar "Canva" ni "CapCut" en el producto, la publicidad ni los textos.

## Estado

**Etapa 0 — Fundaciones (completada).** La app compila, corre y muestra la pantalla de
inicio y el esqueleto del editor. Todavía no hay lienzo real ni cuentas.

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
```

`npm run dev` escucha en toda la red local (`host: true`), así que podés abrir la app desde
el celular con `http://IP-DE-TU-PC:5173` estando en la misma Wi-Fi.

## Estructura

```
src/
├── App.tsx              # navegación entre inicio y editor (sin router todavía)
├── main.tsx
├── styles.css           # Tailwind v4 + tokens de color
├── components/
│   ├── Home.tsx         # pantalla de inicio: presets y proyectos
│   └── EditorShell.tsx  # esqueleto del editor (sin Fabric todavía)
└── lib/
    └── formats.ts       # tamaños predefinidos y utilidades de escala
docs/
├── analisis-tecnico.pdf # análisis original (24 páginas)
├── analisis-tecnico.txt # mismo texto, extraído para buscar rápido
└── decisions/           # una decisión de arquitectura por archivo (ADR)
```

## Regla de costo cero

No se contrata ningún plan pago antes de cobrar. Los servicios se usan en plan gratuito y
pasar a pago requiere aprobación explícita del dueño. Ver `ROADMAP.md`.
