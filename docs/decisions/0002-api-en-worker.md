# 0002 — La API vive en un Cloudflare Worker

- **Estado:** aceptada
- **Fecha:** 2026-12-08
- **Decide:** dónde corre el backend propio

## Contexto

Hay tres cosas que no pueden correr en el navegador porque necesitan claves secretas:
firmar subidas a R2, llamar a los proveedores de IA y controlar créditos. Las opciones son
un Worker de Cloudflare o Supabase Edge Functions.

## Decisión

La API propia corre en un **Cloudflare Worker** que también sirve los archivos estáticos de
la app.

## Consecuencias

**A favor**

- Acceso directo a R2 sin credenciales cruzadas entre proveedores.
- Un solo despliegue para app y API; los archivos estáticos no consumen pedidos.
- 100.000 pedidos por día gratis, suficiente para el arranque.
- Las claves de IA y de R2 viven en un solo lugar.

**En contra**

- Dos lugares donde mirar cuando algo falla (Supabase y Cloudflare).
- El código del Worker no comparte tipos con la app automáticamente (se resuelve con un
  paquete de tipos compartido cuando duela).

## Nota

Supabase Edge Functions (500.000 invocaciones gratis) queda como plan B si el Worker se
vuelve un problema. El código de negocio debe quedar aislado del runtime para poder migrar.
