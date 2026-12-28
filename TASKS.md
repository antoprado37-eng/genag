# TASKS.md

Estados: `pendiente` · `en curso` · `hecho`.

## Hecho — Identidad visual

- [x] Aplicar tema oscuro elegante: negro carbón, ciruela, violeta y magenta con iluminación sutil.

## Hecho — Etapa 0

- [x] Instalar Git en la PC de desarrollo.
- [x] Elegir ubicación del proyecto fuera de OneDrive (evitar sincronizar `node_modules`).
- [x] Andamiaje: Vite + React + TypeScript + Tailwind v4.
- [x] Pantalla de inicio con tamaños predefinidos (Instagram, flyer A4, menú, etc.).
- [x] Esqueleto del editor con barra superior, herramientas, lienzo y panel.
- [x] Documentación base (README, PROJECT, ARCHITECTURE, ROADMAP, AGENTS, SECURITY).
- [x] ADRs 1 a 4.

## Hecho — Etapa 1

- [x] Definir el esquema del documento (`Document`, `Page`, `Node`) con Zod.
      Un solo comando `updateNode` cubre mover, redimensionar, rotar, texto y estilo.
- [x] Migraciones de versión: hoy solo v1; `migrate()` deja el punto de entrada listo.
- [x] Bus de comandos: `applyCommand`, `invertCommand`, `undo()`, `redo()`, historial acotado a 100.
- [x] Catálogo: `addNode`, `removeNode`, `updateNode`, `moveNode` y `setBackground`.
- [x] Adaptador Fabric.js: dibuja el documento (texto, rectángulo, elipse, imagen) y
      traduce arrastre, escala, rotación y edición de texto a comandos.
- [x] Selección, arrastre, redimensión y rotación con puntero y tacto (Fabric usa eventos
      de puntero; falta probar en un celular real).
- [x] Panel de texto: tipografías del sistema, tamaño, color, negrita, cursiva,
      alineación e interlineado.
- [x] Capas: orden, visibilidad, duplicar, bloquear y eliminar.
- [x] Guardado local en IndexedDB con autoguardado y recuperación al recargar.
- [x] Exportación a PNG, JPG y WebP, al doble de resolución y con tope de 12 MP.
- [x] Pruebas del documento, comandos e historial (21 pruebas).
- [x] Panel de propiedades que no tapa el lienzo (columna en tabletas, hoja inferior en
      celulares) y botón "Editar elemento" al seleccionar.
- [x] Imágenes alineadas con su posición real y tiradores de esquina más grandes.

### Pendiente de la Etapa 1

- [x] Zoom y paneo del lienzo: pellizco con dos dedos, Ctrl + rueda y controles.
- [ ] Probar el zoom con pellizco en un celular real.
- [x] Exportar PNG con fondo transparente (para logos y stickers).
- [x] Varios diseños: portada con miniaturas, abrir, renombrar y borrar.
- [x] Selección múltiple: Shift + clic, mover y alinear varios elementos.
- [x] Galería de plantillas: 23 diseños editables, categorías y miniaturas reales.
- [x] Fondos con degradado, texto con contorno/sombra y ajustes de imagen.
- [x] Guías magnéticas, zonas seguras, copiar/pegar, formas y stickers.
- [x] QR local, resaltado de texto y alineación contra la selección.
- [x] Animaciones por elemento y exportación a video MP4/WebM.
- [x] Copiar/aplicar estilo entre elementos.
- [x] Cambiar el tamaño de la página reescalando el diseño.
- [x] Distribuir la selección con espacios iguales.
- [x] Recorte de imágenes por lado.
- [x] Exportar/importar diseños como archivo JSON.
- [x] Exportar a PDF de una página para imprimir.
- [x] Subir/bajar capas con botones y atajos Ctrl+] / Ctrl+[.
- [x] Duplicar proyectos desde la portada.
- [x] Buscador de proyectos y plantillas en la portada.
- [x] Renombrar proyectos desde la portada.
- [x] Animaciones en las plantillas de historia (tips, sorteo y cita).
- [x] Cambiar la imagen manteniendo lugar y tamaño.
- [x] Librería de imágenes guardadas en el dispositivo.
- [x] Buscar y reemplazar texto en todo el diseño.
- [x] Versiones guardadas con restauración.
- [x] Pantalla completa y rejilla en el lienzo.
- [x] Páginas múltiples: agregar, duplicar, borrar y cambiar de página.
- [x] Miniaturas de páginas en la barra inferior del lienzo.
- [x] Exportar todas las páginas a un solo PDF.
- [x] Exportar todas las páginas como imágenes PNG.
- [x] Reordenar páginas desde la barra inferior.
- [x] Filtros rápidos de imagen (Vivo, Suave, Apagado, Retro, B/N).
- [x] Guardar en la librería la imagen puesta en el diseño.
- [x] Subrayado y tachado de texto.
- [x] Forma Estrella insertable.
- [x] Forma Triángulo insertable.
- [x] Forma Corazón insertable.
- [x] Forma Rombo insertable.
- [x] Línea superior y color de línea en el texto.
- [x] Voltear cualquier elemento en horizontal/vertical.
- [x] Plantillas gamer: reclutamiento, VS y logro de nivel.
- [x] Más plantillas gamer: torneo A4, estreno y top jugadores.
- [x] Plantillas gamer animadas: victoria, en vivo y nuevo mapa.
- [x] Limpieza de galería: solo packs reales (ZIP, Biblioteca y Nativo).
- [x] Fuentes Anton/Bebas/Montserrat y escenas de la Biblioteca Genag.
- [x] Plantillas del Estudio Nativo en la galería (carga al abrir).
- [x] Biblioteca Genag de elementos insertables en el editor.
- [x] Adornos SVG propios recoloreables (corona, espada, trofeo, mando…).
- [x] Catálogo de 1.860 letras buscables con carga bajo demanda.
- [x] Degradados en texto/formas, soltar foto sobre marco y biblioteca por categorías.
- [x] Grupos serializables: agrupar/desagrupar con transformación de hijos.
- [x] Collage: grillas de fotos independientes (2, 3, 4 y 1+2).
- [x] SVG editable v1: nodo propio con color recoloreable.
- [x] Texto curvo, sombras múltiples y reencuadre de foto con doble clic.
- [x] Borrar elementos fácil: flotante, botón en Propiedades y tachos grandes en Capas.
- [x] Editor junto: riel Plantillas/Fotos y barra flotante al seleccionar.
- [x] Zoom abajo a la derecha con slider; buscador en Plantillas del editor.
- [x] Riel completo: Plantillas, Elementos, Texto, Fotos, Fondos, Marcos, Stickers, Capas.
- [x] Packs GENAG (29 ZIP): 2.881 assets buscables + 13 collages como plantillas.
- [x] Panel vuelve arriba al cambiar de categoría; el lienzo centra lo recién agregado.
- [x] Quitar fondo con IA (y versión sin color para siluetas), con relleno de huecos.
- [x] Capas: al frente/fondo/subir/bajar con un toque al seleccionar.
- [x] Marcos para fotos insertables (círculo, estrella, corazón, triángulo).
- [x] Fotos que cubren el marco (recorte simétrico, sin huecos).
- [x] Subir/Biblioteca pone la foto adentro del marco seleccionado.
- [x] Análisis Canva → Estudio en `docs/canva-analisis.md`.
- [x] Copiar imagen al portapapeles.
- [x] Guardar diseños como plantillas personalizadas.
- [x] Marcos con forma para fotos (círculo, estrella, corazón, triángulo).
- [x] Adornos SVG subibles como imágenes.
- [x] Exportar todas las páginas en un ZIP de PNGs.
- [x] Importar plantillas desde archivo JSON.
- [x] Importar plantillas desde ZIP (varios diseños a la vez).

## Pendiente — producto

- [ ] Elegir nombre definitivo y verificar que la marca esté libre.
- [x] Crear el repositorio en GitHub y subir la Etapa 0 y 1.
- [x] Configurar CI mínima (build + pruebas) en GitHub Actions.
- [ ] Definir las 3 primeras plantillas del rubro.

## Pendiente — lista grande (pedida 2026-12-14)

- [x] Video: importar clips MP4/WebM/MOV al lienzo y guardar originales en IndexedDB.
- [x] Video: recortar inicio/fin, ajustar velocidad (0,5×–4×), invertir reproducción y controlar volumen/silencio.
- [x] Video: integrar clips y su audio en la exportación final del proyecto.
- [x] Video: transiciones entre escenas, keyframes (posición/tamaño/rotación/
      opacidad), subtítulos y grabación de pantalla/cámara.
- [x] Video: controles de velocidad y reversa para clips importados.
- [x] Tablas y gráficos editables.
- [x] Texto: relleno con imagen.
- [x] Dibujo: borrador que borra partes de imágenes con transparencia, tamaño ajustable y deshacer.
- [x] Kit de marca: guardar logo, paleta de colores y tipografías localmente y reutilizarlos en diseños.
- [x] Mockups editables de celular, remera y taza con área para reemplazar por una imagen.
- [x] Mockups: insertar producto, marco y diseño como un conjunto con un solo Ctrl+Z.
- [x] Favoritos de proyectos (marcar, filtrar y guardar localmente).
- [x] Carpetas de proyectos (asignar, cambiar, quitar y filtrar localmente).
- [x] PDF para imprenta: medidas físicas y sangrado configurable.
- [ ] IA generativa (imágenes/fondos): necesita servicio pago o modelo
      local pesado; no entra en "costo cero" por ahora.
- [ ] Música de biblioteca con licencia: solo importar la propia por ahora.

## Pendiente — Etapa 3 y mejoras (2026-12-13)

- [ ] Probar todo en un celular real: pellizco/zoom, paneles, manijas de
      costados, voltear, quitar fondo (memoria) y exportar.
- [x] Marcos para fotos con hueco real: foto recortada con la forma del
      slot (paths de los packs de marcos) + borde encima editable.
- [x] Dibujo libre: pincel (color/grosor) y borrador de trazos en Elementos.
- [x] Collages: máscaras de slot como recorte real (contorno trazado).
- [ ] Collages: decoraciones editables (hoy van horneadas en el arte).
- [x] Varios contornos (más de un borde) en texto y formas.
- [x] SVG: recolorear por parte/capa.
- [x] Barra contextual rica sobre el lienzo según lo seleccionado
      (texto: fuente/tamaño/B-I-U; foto: cambiar/recortar/marco;
      forma: color/borde). Hoy la franja es básica.
- [x] Panel de propiedades con pestañas: Texto / Estilo / Efectos / Posición.
- [x] Inicio estilo referencia: buscador grande arriba y “Tus proyectos”
      antes que las plantillas.
- [ ] Quitar fondo: seguir mejorando en fotos oscuras/realistas (hoy
      fp16 en el navegador; la primera vez descarga ~85 MB).
- [x] Quitar fondo: reducir el consumo de memoria del relleno de huecos con una cola tipada
      y pruebas de exterior/huecos/dimensiones inválidas (CI verde).
- [x] Packs: nombres descriptivos para ítems de packs genéricos de 100;
      se conserva categoría y numeración útil para distinguir variantes.
- [ ] Packs: revisar y, si corresponde, retirar PNG duplicados de los packs SVG.
- [ ] Optimizar peso del repo (packs ~340 MB en `public/`): comprimir o
      bajar resolución donde se pueda sin perder calidad visible.

## Notas

- No agregar tareas sin criterio de aceptación.
- Una tarea por rama y por PR.
