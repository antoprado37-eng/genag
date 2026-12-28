# CONTINUAR.md — Estado de GENAG Studio para seguir con otra IA

> Este archivo existe para que cualquier IA (web o app del celular,
> conectada al repo) pueda retomar el proyecto sin contexto previo.
> Leer también `AGENTS.md`, `PROJECT.md`, `ARCHITECTURE.md` y `PUBLICAR.md`.

## Qué es

GENAG Studio: editor de diseño tipo Canva, gratis y sin bloqueos,
con asistente de IA propio (GENAG IA). Corre en development local;
la publicación web está preparada pero todavía no hecha (ver PUBLICAR.md).

## Cómo correr / verificar

```bash
npm install
npm run dev -- --host 0.0.0.0 --port 5173   # celu: http://<IP-de-la-PC>:5173 (misma Wi-Fi)
npm run typecheck
npm test                                     # 144 pruebas
npm run build
```

PC de referencia del dueño: i3 M380, 5.8 GB RAM. Nada pesado ni monorepo.

## Mapa rápido del código

| Zona | Archivos clave |
|---|---|
| Documento (fuente de verdad, Zod) | `src/lib/document/schema.ts`, `factory.ts` |
| Motor Fabric (solo dibuja) | `src/lib/editor/engine.ts` |
| Estado/comandos/historial | `src/lib/editor/store.ts`, `commands.ts`, `history.ts` |
| Editor (UI) | `src/components/editor/` (Editor, TopBar, ToolRail, InsertPanel, PropertiesPanel, CanvasStage, AiPanel, VideoTimeline) |
| GENAG IA | `src/lib/ai/` — `layout.ts` (spec→documento), `planner.ts`, `prompt.ts`, `context.ts` (búsqueda/cuartos), `quality.ts` (puntaje), `recipes.ts`, `preview.ts`, `providers.ts` (Ollama/BYOK/servidor) |
| Packs (2.881 assets) | `public/packs/` + `public/packs-manifest.json` (con medidas/color/bbox) |
| Scripts de packs | `scripts/dimensiones-packs.mjs`, `scripts/analizar-assets.js` (browser, una sola vez) |
| Servidor IA (Etapa 7) | `server/src/index.js` (Cloudflare Worker, cadena de modelos) |

## Reglas que no se rompen

- Costo cero: solo planes/servicios gratuitos. Nada pago sin OK explícito del dueño.
- Claves: nunca en el repo ni en el bundle. BYOK vive en el navegador del
  usuario; las del servidor, solo como secretos de Cloudflare.
- No copiar marca/interfaz/plantillas de Canva/CapCut. UI en español rioplatense simple.
- El documento manda: toda mutación por el bus de comandos; Fabric solo dibuja.
- Desktop no se toca al hacer cambios móviles (usar variantes `max-md:`).
- Los cambios de esta etapa están en la rama `design/identidad-oscura-elegante` y en el PR #1; no afirmar que ya están en `main` hasta que el PR se integre.
- Commits chicos, en la rama de trabajo y el PR abierto; `main` todavía no contiene estos cambios.

## Estado (Etapas 1 a 7 completas)

- Editor completo: texto/formas/fotos/SVG/path/tabla/gráfico, grupos,
  máscaras, collages, multi-página, animaciones, video con música,
  quitar fondo, QR, dibujo libre, exports PNG/JPG/WebP/PDF/ZIP/transparente.
- 2.881 assets buscables (medidas, color promedio y caja del sujeto),
  fondos curados de plantillas, 23 plantillas por categoría + nativo/collages.
- GENAG IA: chat que genera hasta 3 propuestas reales (preview offscreen),
  puntaje visual determinista (ordenadas), recetas por categoría, grupos y
  máscaras, auto-revisión si puntúa flojo, ajuste conversacional, y respaldo
  con plantilla si la IA no responde.
- Fotos de internet gratis en el panel Fotos (Wikimedia Commons, con licencia).
- GIF/WebP animados se mueven en el lienzo y en el video.
- Interfaz móvil específica: lienzo grande, barra inferior de categorías,
  catálogos temporales que se cierran al elegir, páginas compactas, zoom
  por pellizco y por botones, áreas seguras. Layout revisado en 360/390/430 px;
  falta validar gestos y rendimiento en un celular físico.

## Pendiente (en orden)

1. **Más ZIP del dueño** (queda en su carpeta Descargas): importar packs
   nuevos sin borrar nada — extraer a `public/packs/`, deduplicar por hash,
   regenerar manifiesto (`node scripts/dimensiones-packs.mjs` y el script de
   navegador `scripts/analizar-assets.js` por tandas), actualizar los totales
   que exige `context.test.ts` (hoy espera 2.881), commitear y pushear.
2. **Peso del repo**: los packs pesan ~323 MB. Convertir/comprimir antes de
   publicar si hace falta (o mover a R2 más adelante).
3. **Publicación Cloudflare** (gratis, lo guía `PUBLICAR.md`): Pages para la
   app + Worker `server/` con secretos solo en Cloudflare. La cuenta y los
   secretos los pone el dueño en su panel; nunca pedirlos por chat.
4. Pruebas reales en celular (viene reportando el dueño; ya quedó usable).

## Lo que NO está en el repo (a propósito)

- Diseños guardados en el navegador del dueño (IndexedDB/localStorage):
  para respaldar uno, "Descargar → Guardar copia (JSON)".
- La clave BYOK de IA del dueño (vive en su navegador) y los secretos del
  servidor (irán a Cloudflare). No pedirlos nunca.
- `node_modules/` y `dist/` (se regeneran con `npm install` / `npm run build`).

## Cómo seguir desde el celular con otra IA

1. Abrir este repo en la app que conecte GitHub con tu cuenta
   (si el repo es privado, la IA solo entra con tu cuenta conectada;
   si es público, alcanza el link).
2. Pedirle que lea este archivo y `AGENTS.md` antes de tocar nada.
3. Que trabaje en rama/PR y vos aprobás antes de mezclar a `main`.
4. Nunca pegar contraseñas, tokens ni claves en el chat.
