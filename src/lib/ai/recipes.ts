import { foldText } from '../packs'

/**
 * GENAG IA — Etapa 4B: recetas de composición por categoría.
 *
 * Esqueletos destilados a mano de las plantillas por categoría de
 * `templates.ts` (proporciones en fracciones, orden de capas y roles
 * tipográficos probados). No se importan los builders de plantillas a
 * propósito: devuelven documentos enteros (algunos pesados o
 * asíncronos) y la ruta IA solo necesita la estructura. Cada receta
 * nombra su plantilla fuente para mantener la trazabilidad.
 *
 * El contexto adjunta como mucho UNA receta (la que matchea el
 * pedido); el prompt la inyecta y el modelo varía textos, paleta,
 * fondo y héroe dentro de esos slots.
 */

export type DesignRecipe = {
  id: string
  name: string
  keywords: string[]
  /** Bloque listo para el prompt: slots en fracciones y orden de capas. */
  prompt: string
}

export const RECIPES: DesignRecipe[] = [
  {
    id: 'flyer-evento',
    name: 'Flyer de evento',
    keywords: ['flyer', 'torneo', 'evento', 'gamer', 'concierto', 'show', 'fiesta'],
    prompt: `RECETA FLYER DE EVENTO (de "Flyer gran evento"):
- Fondo foto temático a página completa (oscuro, con filters brightness -0.3) o degradiente oscuro de paleta.
- Eyebrow caption con tracking arriba de todo (ej. "COPA · 2026").
- Título Anton enorme centrado en y≈0.16..0.32, scale 1.3..1.8, con sombra suave o degradado de paleta. Corto: 1-3 palabras.
- Subtítulo Bebas (font condensed) centrado en y≈0.34, en $texto o $acento.
- Héroe (personaje/producto/mando) centrado y≈0.42..0.68 si el tema lo pide; si la foto de fondo ya es el espectáculo, saltealo.
- Píldora de acción como GRUPO [rect $acento radius alto + texto $fondo centrado] en y≈0.62 (misma rotation -3..3 en ambos hijos si se rota).
- Pie centrado en y≈0.74 con instrucción corta ("ANOTATE EN EL LINK").
- Destellos chicos en esquinas. Alineación: todo centrado.`,
  },
  {
    id: 'tarjeta-personal',
    name: 'Tarjeta personal',
    keywords: ['tarjeta personal', 'tarjeta de contacto', 'contacto', 'tarjeta', 'presentacion'],
    prompt: `RECETA TARJETA PERSONAL (de "Tarjeta gamer" / "Tarjeta clásica"):
- Formato horizontal (preset tarjeta 1050x600).
- Foto/fondo temático a página completa; si es clara, tarjeta central rect $superficie con radius en x≈0.13..0.87, y≈0.17..0.83 y todo el texto adentro en oscuro.
- Avatar/foto circular a la izquierda (frame circle, x≈0.07, y≈0.28, w≈0.28) o centrada arriba en la variante clásica.
- Nombre en Anton grande a la derecha de la foto (o centrado en la clásica), rol/profesión en condensed $acento debajo.
- Datos en sans, alineados a la misma x que el nombre, con aire entre renglones (WhatsApp, Instagram, ciudad). Sin foto de avatar: monograma en círculo con la inicial como GRUPO [elipse + letra].`,
  },
  {
    id: 'invitacion',
    name: 'Invitación',
    keywords: ['invitacion', 'boda', 'baby shower', 'cumpleanos', 'quince', 'casamiento'],
    prompt: `RECETA INVITACIÓN (de "Invitación de boda" / "Baby shower"):
- Formato vertical (preset invite). Fondo delicado (florales/coquette) a página completa.
- Borde fino interior: rect sin relleno (fill "#00000000", stroke dorado/suave) a 0.055 del borde, o marco SVG de MARCOS.
- Línea manuscrita en script italic grande centrado en y≈0.22 ("Nos casamos", "en honor a").
- Nombres en Anton o elegant centrados en y≈0.33 (scale 1..1.3).
- Fecha y hora en sans centrado en y≈0.48; lugar/dirección debajo en y≈0.55.
- Cierre cálido en y≈0.65 ("¡Te esperamos!").
- Opcional: foto de la pareja/producto con mask de MÁSCARAS + su borde.svg hermano al costado, nunca tapando los nombres.`,
  },
  {
    id: 'menu-lista',
    name: 'Menú / lista de precios',
    keywords: ['menu', 'carta', 'lista de precios', 'precios', 'cafeteria', 'restaurante', 'salon', 'peluqueria'],
    prompt: `RECETA MENÚ O LISTA DE PRECIOS (de "Menú elegante" / "Lista de precios"):
- Formato vertical (menu-a4 o flyer). Fondo mármol/papel/vintage a página completa con velo suave si el texto va encima.
- Título Anton centrado arriba en y≈0.08 (scale 1.2). Si hay ilustración de oficio, chica arriba a la derecha.
- Secciones en condensed $acento con tracking, centradas (o a la izquierda en lista de servicios), separadas con aire: cada sección en su franja (y≈0.22, 0.38, 0.54…).
- Ítems en sans cuerpo, centrados si es menú o a la izquierda con precio al final si es lista. Renglones cortos, nada de párrafos.
- Pie italic centrado abajo ("Te esperamos", horarios, WhatsApp).`,
  },
  {
    id: 'logo',
    name: 'Logo / marca',
    keywords: ['logo', 'logotipo', 'marca', 'monograma', 'clan', 'escudo', 'isologo'],
    prompt: `RECETA LOGO (de "Logo monograma" / "Logo gaming"):
- Formato cuadrado. Fondo oscuro sólido/degradiente o foto galaxia/cyberpunk oscurecida con filters.
- Símbolo centrado arriba (y≈0.15..0.55): monograma como GRUPO [elipse con stroke $acento + letra Anton blanca adentro] o héroe PNG con alfa grande con sombra.
- Nombre de la marca en Anton centrado en y≈0.62 (scale 1.2..1.6).
- Tagline/slogan en condensed con tracking 0.3 centrado debajo, en $acento o $textosuave.
- Nada más: el logo es pocos elementos, limpios y con aire. Sin píldoras ni pies.`,
  },
  {
    id: 'catalogo',
    name: 'Catálogo de productos',
    keywords: ['catalogo', 'productos', 'tienda', 'shop', 'venta'],
    prompt: `RECETA CATÁLOGO (de "Catálogo de productos"):
- Formato vertical. Fondo claro ($fondo) o $superficie lisa.
- Título Anton centrado arriba en y≈0.06.
- Grilla 2x2 de tarjetas como GRUPOS: cada tarjeta = [foto del producto (fit cover o contain según su medida), nombre en sans peso 700 centrado, precio en $acento centrado]. Tarjetas en x≈0.07 y x≈0.52, filas en y≈0.17 y y≈0.55, mismo tamaño para todas.
- Sin deco que compita: la foto de cada producto ES el héroe de su tarjeta.`,
  },
  {
    id: 'cv',
    name: 'Currículum',
    keywords: ['curriculum', 'cv', 'resume', 'currículum'],
    prompt: `RECETA CURRÍCULUM (de "Currículum moderno"):
- Formato vertical A4. Banda lateral oscura a la izquierda (rect x=0, w≈0.35, todo el alto, $fondo oscuro).
- Foto circular en la banda arriba (frame circle), nombre Anton centrado dentro de la banda, rol en $acento, datos de contacto en sans chico alineados adentro de la banda.
- A la derecha del 0.40: secciones con título Anton oscuro ("EXPERIENCIA", "ESTUDIOS", "CONTACTO") y cuerpo sans liviano debajo de cada uno, con aire entre secciones. Nada centrado fuera de la banda.`,
  },
  {
    id: 'infografia-pasos',
    name: 'Infografía de pasos',
    keywords: ['infografia', 'pasos', 'proceso', 'tutorial', 'como funciona'],
    prompt: `RECETA INFOGRAFÍA DE PASOS (de "Infografía de pasos"):
- Formato vertical. Banda superior rect $superficie oscura de ancho completo (y=0, h≈0.16) con título Anton $texto centrado adentro, centrado verticalmente.
- 3-4 filas de pasos equidistantes como GRUPOS: [círculo $acento con número $fondo adentro] a la izquierda (x≈0.10), título del paso en sans peso 700 y descripción en sans chico a la derecha del círculo, misma x para todos los pasos.
- Fondo claro. Sin héroe: los números son el sistema visual.`,
  },
  {
    id: 'portada',
    name: 'Portada / miniatura',
    keywords: ['portada', 'miniatura', 'youtube', 'thumbnail', 'libro', 'tapa', 'video'],
    prompt: `RECETA PORTADA O MINIATURA (de "Miniatura de YouTube" / "Portada de libro"):
- Horizontal 16:9 para YouTube (preset yt-thumb) o vertical para libro (preset flyer-a4 chico): el fondo es foto temática a página completa (graffiti/galaxia) con velo si el título va encima.
- Héroe grande a un lado o al centro con sombra fuerte (o con mask de MÁSCARAS + borde si es foto): ocupa al menos 35% del ancho.
- Título Anton gigante en 2 líneas cortas (scale 1.6..2.2), centrado o a la izquierda contraria al héroe, en $texto con $acento en la segunda línea o degradado.
- Píldora/CTA como GRUPO [rect $acento + texto] abajo ("MIRÁ EL VIDEO") solo en miniatura; en libro, autor en condensed con tracking al pie.`,
  },
]

function singularizeWord(word: string): string {
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1)
  return word
}

/**
 * Receta que matchea el pedido (palabra por palabra, con sinónimos de
 * singular/plural). Sin match devuelve undefined y el planner usa la
 * receta genérica por capas.
 */
export function matchRecipe(query: string): DesignRecipe | undefined {
  const folded = foldText(query)
  const tokens = new Set(
    folded
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .flatMap((word) => [word, singularizeWord(word)]),
  )
  let best: DesignRecipe | undefined
  let bestScore = 0
  for (const recipe of RECIPES) {
    let score = 0
    for (const keyword of recipe.keywords) {
      const foldedKeyword = foldText(keyword)
      if (foldedKeyword.includes(' ')) {
        if (folded.includes(foldedKeyword)) score += 2
      } else if (tokens.has(foldedKeyword) || tokens.has(singularizeWord(foldedKeyword))) {
        score += 1
      }
    }
    if (score > bestScore) {
      best = recipe
      bestScore = score
    }
  }
  return bestScore > 0 ? best : undefined
}
