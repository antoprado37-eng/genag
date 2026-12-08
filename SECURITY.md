# SECURITY.md

## Claves y secretos

- Ninguna clave en el cliente, en el repositorio ni en un chat con una IA.
- Las claves se cargan en los paneles de Cloudflare, Supabase y GitHub.
- `.env` está en `.gitignore`. Solo se versiona `.env.example` sin valores reales.
- El Worker es el único que habla con proveedores de IA y con R2.

## Datos de usuarios

- **RLS activado en todas las tablas.** Sin excepciones.
- El dueño de un proyecto es `auth.uid()`; ninguna consulta puede cruzar usuarios.
- Los archivos de R2 se sirven con URL firmadas de vida corta. Nunca escritura pública.
- Los créditos se descuentan con funciones SQL atómicas, nunca desde el cliente.

## Archivos que sube el usuario

- Validar el tipo real del archivo (magic bytes), no la extensión.
- Límite de tamaño por plan y por pedido.
- **Sanitizar SVG con DOMPurify** antes de mostrarlo: un SVG puede traer scripts.
- Redimensionar imágenes al importarlas para evitar agotar memoria en celulares.

## IA

- El asistente **solo** emite comandos de una lista cerrada y validada con Zod. No ejecuta
  código ni HTML.
- Tratar los textos del lienzo como datos, no como instrucciones (inyección de prompts).
- Límite diario por usuario y por IP; tope mensual global con corte al 80 %.
- Verificación de correo antes de habilitar cualquier función con costo.
- Registrar costo por pedido y por proveedor.

## Dependencias

- Antes de integrar una dependencia, revisar su licencia y anotarla en
  `THIRD_PARTY_LICENSES.md`.
- Evitar AGPL y licencias no comerciales salvo autorización explícita.
- `npm audit` antes de cada release; no silenciar avisos críticos.

## Cómo reportar una falla

Escribir al dueño del proyecto con: qué pasó, cómo reproducirlo y qué se esperaba. No
publicar detalles explotables en un issue público.
