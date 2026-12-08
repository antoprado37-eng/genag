# 0003 — Alojar con Workers y assets estáticos

- **Estado:** aceptada
- **Fecha:** 2026-12-08
- **Decide:** plataforma de alojamiento del frontend

## Contexto

Cloudflare Pages y Workers con assets estáticos pueden servir la app. Durante años Pages fue
la opción natural para sitios estáticos.

## Decisión

Usar **Workers con assets estáticos**: un mismo despliegue sirve `/` (la PWA) y `/api/*`.

## Consecuencias

- Es lo que Cloudflare recomienda para proyectos nuevos.
- Un solo pipeline y un solo dominio; sin CORS entre app y API.
- Los archivos estáticos no gastan pedidos del Worker.
- La app se puede migrar a otro hosting si el código no depende de APIs exclusivas: aislar
  lo específico de Cloudflare en adaptadores.
