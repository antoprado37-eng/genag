# ARCHITECTURE.md

## Resumen

```
Celular / navegador (PWA)
   │
   ├── Supabase  ── sesión + Postgres (metadatos, créditos, planes) con RLS
   │
   └── Worker de Cloudflare ── /api
         ├── firma de subidas a R2
         ├── proxy de IA (las claves nunca salen del servidor)
         ├── control de créditos y límites
         └── búsqueda de fotos de stock (con caché)
```

Los archivos pesados viven en **Cloudflare R2** (10 GB gratis, sin costo de salida). El
documento del diseño se guarda como JSON versionado, primero en el dispositivo
(IndexedDB) y después se sincroniza.

## Capas del editor

1. **Modelo de documento** (`JSON` propio, validado con Zod). Es la única fuente de verdad.
   Contiene páginas, elementos con id estable, estilos y referencias a recursos.
2. **Bus de comandos.** Toda mutación —del usuario o del asistente— es un comando
   validado y reversible, registrado en el historial. Deshacer y rehacer son gratis.
3. **Adaptador de dibujo.** Traduce el documento a Fabric.js para dibujar y traduce los
   gestos de vuelta a comandos. **Fabric no se guarda nunca**: su JSON interno cambia entre
   versiones y mezcla dibujo con diseño.
4. **Interfaz.** React + Tailwind. Estado de UI liviano (Zustand) separado del documento.

> Regla: un solo dueño del estado (el documento). Fabric es vista, no memoria.

## Por qué el modelo propio

El asistente tiene que leer y escribir el diseño en un formato estable y validable. Con el
JSON de Fabric, cualquier actualización menor de la librería rompe los proyectos guardados y
la IA no puede razonar sobre píxeles internos. El costo es una capa de traducción que se
escribe una vez.

## Decisiones tomadas

| # | Decisión | Archivo |
|---|---|---|
| 1 | Modelo de documento propio versionado | `docs/decisions/0001-modelo-de-documento.md` |
| 2 | API en Cloudflare Worker | `docs/decisions/0002-api-en-worker.md` |
| 3 | Alojamiento con Workers + assets estáticos | `docs/decisions/0003-alojamiento-workers.md` |
| 4 | App única en vez de monorepo (por hardware) | `docs/decisions/0004-app-unica.md` |

## Pendiente de definir

- Proveedor concreto de IA por capacidad (imágenes, quitar fondo, asistente).
- Estrategia de sincronización exacta (espera + agrupado) y resolución de conflictos.
- Hospedaje final del Worker y dominio.

## Qué no existe todavía

Nada de esto está implementado: son decisiones y plano. En la Etapa 0 solo hay interfaz
estática. Ver `ROADMAP.md` y `TASKS.md`.
