# ROADMAP.md

Cada etapa cierra con un criterio verificable. No se empieza una etapa sin cumplir el
criterio de la anterior.

Duración estimada: 2 a 3 horas por día, con la IA escribiendo la mayor parte del código.
Son estimaciones, no compromisos.

## Restricción de hardware

La PC de desarrollo tiene un i3 de 2010 con 5,8 GB de RAM. Consecuencias:

- Nada de monorepo, ni de correr Playwright o Vitest localmente mientras se programa.
- `npm run dev` y `npm run build` funcionan, pero conviene cerrar Chrome y WhatsApp antes
  de compilar.
- Las tareas pesadas (CI, pruebas de navegador, builds grandes) se hacen en GitHub
  Actions o en Codespaces, no en la PC.

## Etapa 0 — Fundaciones ✅

Repositorio, documentación compartida, app que compila y corre.

**Criterio de salida:** `npm run build` pasa sin errores y la app se abre en el navegador.
**Estado:** cumplido.

## Etapa 1 — Núcleo del editor (en curso)

En este orden, porque cada paso usa el anterior:

1. Esquema del documento con Zod + pruebas. ✅
2. Bus de comandos con deshacer y rehacer. ✅
3. Adaptador de dibujo con Fabric.js. ✅
4. Interfaz táctil: barra inferior, paneles deslizables, gestos de zoom. 🟡
   (paneles adaptados a celular; falta zoom con pellizco y prueba en aparato real)
5. Guardado local en IndexedDB (autoguardado). ✅
6. Exportación a PNG, JPG y WebP. ✅

**Criterio de salida:** crear una publicación de Instagram, poner texto, una forma y una
imagen, recargar la página sin perder nada y descargar un PNG desde el celular.

**Estado:** cumplido en navegador de escritorio (probado con texto, formas, imagen,
recarga y descarga PNG). Falta la prueba en celular real y el zoom táctil antes de cerrar.

## Etapa 2 — Cuentas y nube (3 a 4 semanas)

Supabase Auth (correo + Google), tabla de proyectos con RLS, subida de imágenes a R2 con
URL firmadas, sincronización agrupada.

**Criterio de salida:** dos dispositivos distintos ven el mismo proyecto del mismo usuario,
y otro usuario no puede verlo ni pidiéndolo por API.

**Fin del MVP.**

## Etapa 3 — Recursos y fotos (4 a 6 semanas)

Formas, iconos (Lucide), buscador de Pexels/Unsplash con crédito visible y caché, 20
plantillas originales del rubro.

**Criterio de salida:** un usuario nuevo arma un menú completo usando solo plantillas y
recursos, sin subir nada propio.

## Etapa 4 — IA y asistente (4 a 6 semanas)

Estudio de IA (generar imágenes, quitar fondo por API) con créditos y topes; chat que ejecuta
comandos validados y reversibles.

**Criterio de salida:** "hacé un flyer de hamburguesas 2x1 para el viernes" produce un diseño
editable que se puede deshacer con Ctrl+Z.

## Etapa 5 — Beta pública y PRO (2 a 3 semanas)

Mercado Pago, plan PRO, marca de agua en el plan gratuito, verificación de correo, panel
mínimo de consumo.

**Criterio de salida:** una persona real paga la suscripción y recibe el plan.

## Etapa 6 — Video (fase aparte)

- 6a: diseños animados con música y exportación MP4 (WebCodecs), 1 a 2 meses.
- 6b: línea de tiempo, cortes, transiciones, 2 a 3 meses.
- 6c: subtítulos automáticos con Whisper en el navegador.
- 6d: IA de video (voz, reencuadre, quitar fondo), solo con créditos comprados.

## Regla de costo cero

- Todo en plan gratuito hasta que los ingresos cubran el siguiente plan pago.
- Pasar a pago requiere aprobación explícita del dueño.
- Proveedores de IA con crédito prepago chico, nunca facturación abierta.
- Tope global de gasto de IA configurado desde el primer día que la IA exista.
