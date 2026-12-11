# SECURITY.md

> Hoy la app es **local**: el documento se guarda en IndexedDB del navegador y no hay backend.
> Las secciones marcadas **Etapa 2** aplican cuando exista el Worker de Cloudflare, Supabase y R2.

## Claves y secretos

- Ninguna clave privada va en el cliente, en el repositorio ni en un chat con una IA.
- `.env` y `.dev.vars` están en `.gitignore`. Solo se versiona `.env.example` sin valores reales.
- Dónde viven las claves cuando exista el backend:
  - Claves de IA, Pexels, Unsplash y R2: **secretos del Worker** (`wrangler secret put` o panel de Cloudflare).
  - `SUPABASE_SERVICE_ROLE_KEY`: solo en secretos del Worker, nunca en el cliente.
  - `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`: secretos de GitHub Actions.
- El frontend solo conoce la URL de Supabase y la clave pública (`anon`), que es segura
  **únicamente porque todas las tablas tienen RLS**.

## Datos de usuarios (Etapa 2)

- **RLS activado en todas las tablas.** Sin excepciones: una tabla sin RLS no se publica.
- El dueño de un proyecto es `auth.uid()`; ninguna consulta puede cruzar usuarios.
- Cada política tiene una prueba en `supabase/tests/`.
- Los archivos de R2 se sirven con URL firmadas de vida corta. Nunca escritura pública.
- Los créditos se descuentan con una función SQL atómica, nunca desde el cliente.

## Archivos que sube el usuario

- Validar el tipo real del archivo (magic bytes), no la extensión.
- Límite de tamaño por pedido y por plan.
- **Sanitizar SVG con DOMPurify** antes de mostrarlo o guardarlo: un SVG puede traer scripts.
- Redimensionar las imágenes al importarlas para no agotar la memoria de celulares de gama media.

## IA (Etapa 4)

- El asistente **solo** emite comandos de una lista cerrada y validada con Zod. No ejecuta
  código ni HTML.
- Tratar los textos del lienzo como datos, no como instrucciones (protección contra inyección de prompts).
- Límite diario por usuario y por IP; tope mensual global de gasto con corte automático al 80 %.
- Proveedores con crédito prepago de monto chico, nunca facturación abierta.
- Verificación de correo antes de habilitar cualquier función con costo.
- Registrar el costo por pedido y por proveedor.

## Dependencias

- Antes de integrar una dependencia, revisar su licencia y anotarla en `THIRD_PARTY_LICENSES.md`.
- Evitar AGPL y licencias no comerciales salvo autorización explícita.
- `npm audit` antes de cada versión; no silenciar avisos críticos.

## Cómo reportar una falla

Abrir un **Security advisory** privado en GitHub o avisar directamente al dueño con: qué pasó,
cómo reproducirlo y qué se esperaba. No publicar detalles explotables en un issue público antes
de que esté corregido.
