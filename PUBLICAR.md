# Publicar GENAG Studio (gratis, Cloudflare)

Objetivo: un link público que funcione en celu y compu, con la IA
protegida (la clave nunca va en el navegador de la gente).

La app ya está preparada: en el panel de IA hay 3 modos — Ollama en tu
PC, tu clave gratis (BYOK) y **GENAG IA (servidor propio)**, que es el
que se usa cuando está publicada.

## Paso 1 — Publicar la app (Cloudflare Pages)

1. Creá una cuenta gratis en https://dash.cloudflare.com
2. Workers & Pages → Create → Pages → Connect to Git → elegí el repo
   `antoprado37-eng/genag`, rama `main`.
3. Build: `npm run build` · Output: `dist` · Node: el que detecte.
4. Deploy. Te queda una dirección tipo `genag.pages.dev`.

Nota: el repo trae muchos archivos de packs. Si Pages rechaza el
subido por tamaño, el siguiente paso es mover los packs a Cloudflare
R2 (también gratis) — la app ya los pide por URL relativa.

## Paso 2 — Publicar el servidor de IA (Worker)

Queda en `server/` (código sin dependencias, plan gratuito).

Con una PC con Node (en una carpeta aparte, no hace falta tocar la app):

1. `cd server`
2. `npx wrangler login` (abre el navegador, cuenta de Cloudflare)
3. Secretos (ponerlos en Cloudflare, **nunca** en el repo ni en el chat):

   ```
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put GROQ_API_KEY
   npx wrangler secret put OPENROUTER_API_KEY
   ```

   Con una sola clave ya anda; con dos o tres hay cadena automática
   (si Gemini da 503, salta a Groq/OpenRouter solo).
4. `npx wrangler deploy`
5. Queda algo como `https://genag-ai.<tu-cuenta>.workers.dev`.
   Probá `GET /api/health`: responde `{ "ok": true, "providers": [...] }`.

Variables opcionales en `server/wrangler.toml` (`[vars]`):
`GEMINI_MODEL`, `GROQ_MODEL`, `OPENROUTER_MODEL`,
`ALLOWED_ORIGIN` = dirección de tu Pages (ej. `https://genag.pages.dev`)
para que solo tu sitio pueda usar el servidor.

## Paso 3 — Apuntar la app al servidor

En la app publicada: **IA → Proveedor → GENAG IA (servidor propio)** y
en «Dirección del servidor» pegá `https://genag-ai.<tu-cuenta>.workers.dev`.
Botón «Probar conexión» hasta que diga OK.

Si el Worker queda en el mismo dominio que Pages (ruta `/api/*`),
podés dejar el campo vacío: la app usa `/api/plan` del mismo sitio.

## Qué pasa si un modelo se satura

- El servidor reintenta y salta al siguiente proveedor solo.
- Si todos fallan, la app muestra un mensaje simple en español.
- Si la IA no responde del todo, el panel deja una **plantilla
  parecida** aplicada como página nueva (nunca un error seco).
- El editor completo (sin IA) funciona igual sin internet.

## Dominio propio (opcional, más adelante)

En Cloudflare: comprás/asociás un dominio y lo conectás a Pages.
El Worker puede quedar en `api.tudominio.com` (custom domain) y
`ALLOWED_ORIGIN` pasa a ser ese dominio.
