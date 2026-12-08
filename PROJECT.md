# PROJECT.md — Visión del producto

## Qué es

Un editor de diseño en el navegador, instalable como app (PWA), que permite a un
emprendedor crear y descargar una pieza gráfica desde el celular en minutos.

No es "un Canva más". Es una herramienta acotada y en castellano para un problema concreto:
**hacer la pieza gráfica del negocio sin diseñador y sin Photoshop.**

## Público inicial

Emprendedores y pequeños comercios de Argentina:

- Food trucks, cafeterías, rotiserías y restaurantes → menús, pizarras, flyers de promo.
- Ferias y artesanos → etiquetas, tarjetas, carteles.
- Servicios (peluquería, uñas, kinesiología) → flyers de turnos y promociones.
- Salones y organizadores → invitaciones.

Todos comparten tres cosas: editan desde el celular, no saben diseño, y ya pagan o pagarían
por algo que les resuelva la pieza.

## Diferencial

1. **Asistente en castellano** que arma y modifica el diseño hablando ("poneme el menú del
   día con estos precios en una hoja A4").
2. **Plantillas del rubro argentino**: menú de pizzería, flyer de promo 2x1, invitación de
   15, cartel de feria. No plantillas genéricas traducidas.
3. **Rápido en celulares baratos**: el MVP apunta a funcionar en un teléfono de gama media
   con poca memoria.

## Modelo de negocio

| Plan | Precio | Incluye |
|---|---|---|
| Gratis | $0 | Editor completo, plantillas básicas, exportar con marca de agua |
| PRO | Suscripción mensual | Sin marca de agua, plantillas premium, alta resolución, proyectos en la nube |
| Créditos | Pago único | Generaciones de IA sueltas (quitar fondo, generar imagen, mejorar resolución) |

- Cobro en Argentina: **Mercado Pago**.
- Cobro al exterior: comerciante registrado (**Paddle** o **Polar**), porque Stripe no opera
  para empresas argentinas.
- La IA **nunca** está en el plan gratuito: es el único costo que se descontrola.

## No-objetivos (por ahora)

- Reemplazar a Canva para equipos de diseño.
- Video profesional (llega recién en la Etapa 6, y solo con WebCodecs en el dispositivo).
- Marketplace con comisiones y pagos a terceros.
- Colaboración en tiempo real.

## Principios

1. **Una cosa bien hecha vale más que diez a medias.** Nada entra al MVP si no es necesario
   para terminar y descargar un diseño simple desde el celular.
2. **Costo cero antes de facturar.**
3. **Identidad propia.** Ni la marca, ni la interfaz, ni las plantillas de la competencia.
4. **El celular es el caso principal, no una adaptación.**
