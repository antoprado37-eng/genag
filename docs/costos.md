# Costos y riesgos (resumen)

Resumen del análisis técnico completo (`docs/analisis-tecnico.pdf` / `.txt`).
**Los precios son de noviembre/diciembre de 2026 y hay que verificarlos antes de cada decisión de gasto.**

## Regla de costo cero (obligatoria)

- No se paga nada antes de cobrar.
- Todo corre en planes gratuitos hasta que los ingresos cubran el siguiente plan pago.
- Pasar a un plan pago requiere **aprobación explícita del dueño**.
- Proveedores de IA solo con crédito prepago de monto chico, nunca facturación abierta.
- El plan gratuito no incluye funciones con costo por uso (IA paga, quitar fondo por API, etc.).

## Costo estimado (USD por mes)

| Servicio | Desarrollo | ~1.000 usuarios activos | ~10.000 usuarios activos |
|---|---|---|---|
| Supabase | 0 (500 MB, 50.000 usuarios activos) | 0 (o 25 en Pro, con aprobación) | 25 |
| Cloudflare R2 | 0 (10 GB gratis, sin costo de salida) | ~0,15 | ~12 |
| Cloudflare Workers | 0 (100.000 pedidos/día) | 0 | 0 a 5 |
| GitHub + Codespaces | 0 (120 horas-núcleo/mes) | 0 | 0 |
| IA en el plan gratuito | 0 | **0 (regla de costo cero)** | **0** |

Durante el desarrollo el costo es **USD 0**. El único costo que puede descontrolarse es la IA:
por eso es solo PRO o por créditos, con tope global y corte automático.

## Referencia de precios de IA (fal.ai, nov. 2026)

| Modelo | Precio |
|---|---|
| FLUX.1 schnell | USD 0,003 por megapíxel |
| FLUX.2 pro | USD 0,03 por imagen |
| Nano Banana 2 | USD 0,08 por imagen |

## Riesgos principales

| Área | Riesgo | Mitigación |
|---|---|---|
| Alcance | Más de 150 funciones para una persona | MVP mínimo y etapas con criterio de salida. |
| Costos | IA sin tope | Solo PRO o créditos; crédito prepago; tope global. |
| Costos | Guardado que escribe en la nube a cada rato | IndexedDB primero; sincronización agrupada. |
| Costos | Supabase gratuito se pausa tras 7 días sin actividad | Aceptable en desarrollo; con usuarios activos no ocurre. |
| Legal | Imitar marca, interfaz o plantillas de Canva/CapCut | Identidad, interfaz y plantillas propias. |
| Legal | `@imgly/background-removal` es AGPL; RMBG es no comercial | Usar BiRefNet (MIT). |
| Legal | Reglas de Pexels y Unsplash | Crédito visible y claves solo en el servidor. |
| Legal | Música comercial sin licencia | Audio del usuario o biblioteca verificada. |
| Técnico | Memoria del lienzo en celulares de gama media | Reducir imágenes al importar; límite de exportación (~12 MP). |

## Proveedores y alternativas elegidas

Fabric.js (MIT) · BiRefNet + Transformers.js · Pexels y Unsplash · Google Fonts vía Fontsource ·
jsPDF + svg2pdf.js · fflate · DOMPurify · Zod · Yjs (futuro) · Mercado Pago para Argentina y
Paddle o Polar para el exterior (Stripe no opera con empresas argentinas; consultar con un contador).
Polotno SDK se descartó por costo (desde USD 199/mes).
