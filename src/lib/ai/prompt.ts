import { PRESETS } from '../formats'
import type { AiMessage } from './provider'
import type { PlannerAsset, PlannerAssetKind, PlannerContextData } from './context'

/**
 * GENAG IA — prompt del planner (Fase A de calidad visual).
 *
 * El modelo devuelve SOLO un JSON con la forma
 * `{ "proposals": [ DesignSpec, DesignSpec, DesignSpec ] }`.
 * Cada spec se valida con el Zod de `layout.ts` y se compila con
 * `compileDesign`: lo que no cumple el contrato se descarta.
 *
 * La Fase A suma: receta de composición por capas, paleta por tokens,
 * 3 arquetipos de propuesta realmente distintos y los assets agrupados
 * por rol (fondos / elementos / marcos / texturas).
 */

const SPEC_CONTRACT = `
Contrato de cada propuesta (DesignSpec):
{
  "name": string (1..120),
  "presetId": string de la lista de presets, o "width"/"height" enteros 16..20000,
  "background": { "color": "#hex" } | { "gradient": { "from": "#hex", "to": "#hex", "angle": 0..360 } } | { "asset": "<url de la sección FONDOS>" },
  "palette": { "fondo": "#hex", "superficie": "#hex", "acento": "#hex", "texto": "#hex", "textosuave": "#hex" },
  "pages": [ { "elements": [ ElementSpec... ] } ]  (1..20 páginas, hasta 120 elementos por página)
}
ElementSpec (rectángulos en fracciones 0..1 de la página; x/y pueden salir apenas del rango para sangrados):
- { "kind": "text", "text": "...", "role": "title"|"subtitle"|"body"|"caption",
    "rect": {"x","y","w","h"}, "color": "#hex" o "$token", "font": "display"|"condensed"|"sans"|"serif"|"mono"|"elegant"|"script",
    "align": "left"|"center"|"right", "weight": 400|700, "italic": bool,
    "scale": 0.5..2.2 (multiplica el tamaño del rol), "tracking": -0.05..0.5 (espaciado entre letras),
    "lineHeight": 0.9..1.8, "underline": bool, "highlight": "#hex"|"$token" (resaltado detrás del texto),
    "curve": 0.15..1.5 (texto en arco, radio como fracción del ancho), "vertical": bool,
    "gradient": {"from","to","angle"} (degradado en las letras), "fillImage": "<url de la lista>" (foto dentro de las letras) }
- { "kind": "image", "asset": "<url de la lista>", "rect": {...},
    "frame": "rect"|"circle"|"star"|"heart"|"triangle", "fit": "cover"|"contain", "radius": number,
    "focus": {"x","y"} 0..1 (dónde está el sujeto en la foto, para el recorte cover),
    "mask": "<url de MÁSCARAS>" (recorta la foto con ese trazado; SOLO fotos JPG, nunca con frame),
    "filters": {"brightness","contrast","saturation","temperature","sharpness"} -1..1, "blur" 0..1, "grayscale"|"sepia": bool }
- { "kind": "shape", "shape": "rect"|"ellipse"|"star"|"triangle"|"heart"|"diamond",
    "rect": {...}, "fill": "#hex", "stroke": "#hex", "strokeWidth": number, "radius": number,
    "gradient": {"from","to","angle"} }
- { "kind": "svg", "asset": "<url de la lista>", "rect": {...}, "color": "#hex" }
- { "kind": "group", "children": [_elementos de arriba, SIN grupos adentro]_ } (atajo semántico: píldora+texto, monograma, tarjeta de producto, paso de infografía; la caja se calcula sola, sin rect propio. Máx. 6 hijos)
- { "kind": "table", "rect": {...}, "rows": 1..12, "cols": 1..8, "cells": ["...", ...], "headerFill": "#hex", "cellFill": "#hex" }
- { "kind": "chart", "rect": {...}, "labels": ["..."], "values": [números], "barColor": "#hex" }
Todos aceptan opcionalmente: "opacity" 0..1, "rotation" -180..180 (grados, gira sobre el centro),
"blendMode": "normal"|"multiply"|"screen"|"overlay"|"darken"|"lighten"|"soft-light"|"hard-light",
"shadow": {"color": "#hex con alfa o $token", "blur": 0..0.2, "offsetX": -0.1..0.1, "offsetY": -0.1..0.1} (fracciones del ancho de página),
"flipX"|"flipY": bool (solo imágenes/SVG/formas, nunca texto) y "animation": { "preset": <id de la lista>, "delay": s, "duration": s, "intensity": n, "repeat": 1..5, "direction": "left"|"right"|"up"|"down" }.
El fondo foto también acepta "focus" y "filters" adentro de background.asset.
Usá SIEMPRE los tokens de tu "palette" ($acento, $texto…) salvo el fondo foto: colores sueltos rompen la coherencia.
`

const COMPOSITION_RECIPE = `
RECETA DE COMPOSICIÓN PROFESIONAL (obligatoria, en este orden de capas; lo último va ENCIMA):
1. FONDO: elegí un fondo de la sección FONDOS (background.asset) o un degradiente de la paleta. Nada de blanco/liso aburrido salvo en el arquetipo editorial. Si el fondo es foto, ocupá toda la página.
2. VELO DE LECTURA: si hay foto de fondo, poné una forma rect negra ($fondo) con opacity 0.25..0.5 cubriendo la zona del texto (o toda la página) para que se lea. Sin velo, el texto sobre fotos queda ilegible.
3. PROFUNDIDAD: sumá 1-3 formas grandes de apoyo detrás del contenido: elipses/rects de $acento o $superficie con opacity 0.15..0.9, en esquinas o bordes, con sangrado (pueden salir de 0..1). Crean capas y movimiento.
4. MARCO / BORDE: un marco SVG de la sección MARCOS o un rect sin relleno (fill "#00000000", stroke $acento, strokeWidth chico, radius) como borde interior a 0.04..0.06 del borde. Enmarca y ordena.
5. HÉROE: UNA imagen o SVG grande y protagonista (ocupa al menos 25% del ancho o 20% del área), cerca del centro o de un lado. Es lo primero que se ve después del título. No lo escondas con opacidad baja. Usá su medida real: si es vertical ponelo en un rect alto a un lado, si es cuadrada al centro, si es horizontal en banda ancha; no lo metas en un rect de proporción contraria (con fit cover se recorta, con contain queda chico).
6. EYEBROW: texto caption corto arriba del título (ej. "TORNEO · 2026", "NUEVO MENÚ"), con tracking natural de mayúsculas. Prepara la lectura.
7. TÍTULO: role title. Ocupa 70..90% del ancho, máximo ~6 palabras por línea, 1 o 2 líneas. Es lo más grande de la página: manda.
8. SUBTÍTULO / CUERPO: role subtitle o body, corto (1-2 líneas). Nunca compite con el título: mucho más chico.
9. PÍLDORA DE ACCIÓN: rect redondeado (radius alto) de $acento + texto $fondo oscuro centrado encima con la fecha, precio o llamada ("SÁBADO 20 HS", "PEDÍ TU TURNO"). Es el detalle que vende.
10. PIE: caption con contacto, dirección o cierre, abajo y discreto.
11. DESTELLOS: 2-5 estrellas/diamantes chicos de $acento en esquinas o cerca del héroe, para terminar el diseño.
Mínimo 8 elementos por página en piezas visuales (flyer/posteo/invitación): fondo + velo + 1-2 formas + marco + héroe + 3 textos + destellos. Si el pedido es texto puro (CV, lista), adaptá: bandas rect de apoyo + jerarquía de títulos + tarjetas.
GRILLA: dejá aire. Márgenes internos 0.07..0.1 en los laterales. Alineá todo a UN criterio (todo centrado o todo a la izquierda con el mismo x); no mezcles. Los rects de texto no se pisan entre sí: cada nivel tiene su franja vertical.
TIPOGRAFÍA: title en display (Anton) peso 700; subtitle en condensed (Bebas Neue) o display peso 700; body/caption en sans liviano; elegant (Playfair) o script (Caveat) solo en invitaciones/editorial y con peso 400. Nada de italic salvo invitaciones/elegante. Textos cortos de verdad: si no entra, recortalo, no achiques la letra. Jerarquía con escala: título héroe con "scale" 1.3..1.9 si es corto (1-3 palabras), subtítulo 0.8..1.1, eyebrow caption 0.9..1.2 con tracking 0.25..0.5 en mayúsculas. Tracking de títulos entre -0.02 y 0.05. lineHeight de títulos 0.95..1.1, de cuerpo 1.2..1.45.
COLOR: paleta de 5 tokens con roles ($fondo manda, $acento aparece 2-3 veces, $texto contrasta fuerte con el fondo). Texto claro sobre fondo oscuro o texto oscuro sobre fondo claro; jamás $acento como texto principal sobre $acento de fondo.
EFECTOS CON CRITERIO (nada al azar; cada efecto cumple una función):
- ROTACIÓN: stickers, destellos, formas de apoyo y píldoras pueden rotar -20..20° (las estrellas de fondo hasta ±45°) para dar energía. El texto principal queda RECTO, salvo badges cortos. Si rotás una píldora (rect), rotá también su texto con el MISMO ángulo y el mismo centro (mismo centro de rect), o se descuadra.
- SOMBRA: solo en título y héroe, máximo 1 por pieza importante: color "#00000066" (negro con alfa) o $fondo, blur 0.02..0.05, offsetY 0.01..0.03, offsetX 0. La sombra separa; no es decoración.
- FILTROS: en el fondo foto usá background.filters: brightness -0.35..-0.1 y contrast 0.05..0.2 para que el texto se lea (mejor que el velo cuando la foto es oscura; podés sumar velo suave arriba). Blur 0.15..0.3 SOLO en el fondo y solo si no hay velo. En el héroe, saturation/contrast/sharpness apenas (0.1..0.3). Un solo elemento con blur por diseño.
- BLENDMODE: "screen" u "overlay" SOLO en formas/texturas/halos decorativos sobre fondos oscuros (resplandores). Todo el texto en "normal".
- DEGRADADO EN TEXTO: máximo UN título por diseño, con from/to de la paleta ($acento→$texto, metálico). No en cuerpo ni en subtítulos.
- FOTO EN LETRAS (fillImage): solo títulos muy cortos (1-3 palabras, scale grande) sobre fondo oscuro o degradiente, con una foto de FONDOS de textura/ambiente, y SOLO en propuestas con background.asset foto en la misma página (la vista previa necesita esa imagen en escena para cargar el patrón a tiempo; sin ella puede verse el degradiente de respaldo). Nunca en cuerpo, nunca si el título puede no leerse.
- RESALTADO (highlight): para fechas o palabras clave dentro de un subtítulo, color $acento con el texto en $fondo. Reemplaza el truco de rect+píldora cuando es una sola palabra.
- CURVA/VERTICAL: "curve" solo en badges circulares con texto corto; "vertical" solo como etiqueta lateral discreta. Nunca en títulos largos. No van juntos.
- FOCO (focus): si sabés dónde está el sujeto de la foto (cara, producto, personaje), poné focus en ese punto (x,y 0..1) para que el recorte cover no lo corte. Si no sabés, dejalo centrado.
- FLIP: flipX solo en un SVG/imagen decorativa asimétrica para que "mire" hacia el título. Nunca en texto ni logos con letras.
- GRUPOS ("group"): solo paquetes semánticos que se mueven juntos al editar: píldora [rect+texto], monograma [elipse+letra], tarjeta de catálogo [foto+nombre+precio], paso [número+textos]. Nada de agrupar el diseño entero ni decoración suelta. Los hijos llevan sus rects normales de página; si el paquete se rota, rotá cada hijo igual y centrado en el paquete.
- MÁSCARAS ("mask"): recortan una FOTO JPG con un trazado orgánico/clásico de la sección MÁSCARAS. Cuando uses una, poné encima su borde.svg hermano (misma carpeta, mismo rect) para que se lea el marco. Nunca en PNG con alfa ni SVG (cortaría el dibujo), nunca junto a frame, y no en fondos de página entera.`


const ARCHETYPES: Array<{ title: string; text: string }> = [
  {
    title: 'Arquetipo 1 — Foto impactante',
    text: 'background con asset de FONDOS temático a página completa (con filters de oscurecimiento y focus si el sujeto está corrido) + velo suave solo si hace falta + héroe grande CON sombra + título centrado enorme (scale 1.4+) con sombra suave o degradado de paleta + píldora de acción con $acento. Oscuro, energético.',
  },
  {
    title: 'Arquetipo 2 — Geométrico con degradiente',
    text: 'background gradient de la paleta (ángulo diagonal) + formas grandes ROTADAS y sangrando por las esquinas con opacity + marco SVG + título a la izquierda recto con stickers rotados −15..15° + destellos en screen sobre el fondo. Dinámico y moderno.',
  },
  {
    title: 'Arquetipo 3 — Editorial claro',
    text: 'fondo claro ($fondo o fondo delicado) + tarjeta central rect $superficie con radius + borde fino interior + elegant (Playfair) o script solo en el detalle manuscrito + sans limpio + acento puntual con highlight en la palabra clave. Prolijo, premium, sin efectos cargados.',
  },
]

const FEW_SHOT = `
EJEMPLO ESQUEMÁTICO de estructura (no copies textos ni uses esta url; es solo el orden de capas):
{"name":"Flyer torneo","presetId":"ig-post","background":{"asset":"<una-url-de-FONDOS>"},"palette":{"fondo":"#14101f","superficie":"#241a3d","acento":"#ffd23f","texto":"#ffffff","textosuave":"#b9b7d6"},"pages":[{"elements":[
{"kind":"shape","shape":"rect","rect":{"x":0,"y":0.55,"w":1,"h":0.45},"fill":"$fondo","opacity":0.45},
{"kind":"shape","shape":"ellipse","rect":{"x":0.72,"y":-0.12,"w":0.45,"h":0.3},"fill":"$acento","opacity":0.25},
{"kind":"svg","asset":"<una-url-de-MARCOS>","rect":{"x":0.05,"y":0.04,"w":0.9,"h":0.92},"color":"$acento","opacity":0.8},
{"kind":"image","asset":"<una-url-de-ELEMENTOS>","rect":{"x":0.3,"y":0.3,"w":0.4,"h":0.35},"fit":"contain","shadow":{"color":"#00000066","blur":0.04,"offsetY":0.02}},
{"kind":"text","text":"TORNEO RELÁMPAGO","role":"caption","rect":{"x":0.1,"y":0.08,"w":0.8,"h":0.06},"color":"$acento","font":"sans","weight":700,"align":"center","tracking":0.35},
{"kind":"text","text":"GRAN TORNEO","role":"title","rect":{"x":0.08,"y":0.14,"w":0.84,"h":0.18},"color":"$texto","font":"display","weight":700,"align":"center","scale":1.4,"shadow":{"color":"#00000066","blur":0.02,"offsetY":0.015}},
{"kind":"text","text":"Premios en efectivo · Inscripción abierta","role":"subtitle","rect":{"x":0.12,"y":0.7,"w":0.76,"h":0.07},"color":"$textosuave","align":"center"},
{"kind":"shape","shape":"rect","rect":{"x":0.3,"y":0.8,"w":0.4,"h":0.07},"fill":"$acento","radius":40,"rotation":-3},
{"kind":"shape","shape":"star","rect":{"x":0.82,"y":0.62,"w":0.08,"h":0.08},"fill":"$acento","rotation":18}
{"kind":"text","text":"SÁBADO 20 HS","role":"body","rect":{"x":0.3,"y":0.815,"w":0.4,"h":0.04},"color":"$fondo","font":"display","weight":700,"align":"center"}
]}]}`

function assetLine(asset: PlannerAsset): string {
  const kind = asset.kind ?? 'elemento'
  const dims =
    asset.width && asset.height
      ? `${asset.width}x${asset.height}${asset.orientation ? ` ${asset.orientation}` : ''}`
      : undefined
  const tone =
    kind === 'fondo' && asset.luminance !== undefined
      ? asset.luminance < 0.35
        ? 'oscuro'
        : asset.luminance > 0.6
          ? 'claro'
          : 'medio'
      : undefined
  const subject = asset.bbox
    ? `sujeto ${Math.round((asset.bbox[2] - asset.bbox[0]) * 100)}x${Math.round((asset.bbox[3] - asset.bbox[1]) * 100)}%`
    : undefined
  const extra = [asset.theme, asset.style, dims, tone, subject, asset.alpha ? 'con alfa' : undefined]
    .filter(Boolean)
    .join(' · ')
  return `- ${asset.url} [${kind}${extra ? ` · ${extra}` : ''}]`
}

function assetSections(assets: PlannerAsset[]): string {
  const sections: Array<[string, PlannerAssetKind]> = [
    ['FONDOS (la foto/patrón para background.asset; elegí UNO por propuesta y mirá su orientación: vertical para historia/flyer alto, cuadrada para posteo; en lienzo horizontal la cuadrada recorta menos)', 'fondo'],
    ['ELEMENTOS (PNG/SVG protagonistas y secundarios; "con alfa" = fondo transparente, ideal héroe/sticker)', 'elemento'],
    ['MARCOS (bordes y marcos SVG decorativos)', 'marco'],
    ['MÁSCARAS (trazados para image.mask: recortan fotos JPG; vienen con su borde.svg hermano en la misma carpeta)', 'mascara'],
    ['TEXTURAS Y EFECTOS (pinceladas, destellos, veladuras)', 'textura'],
  ]
  const parts: string[] = []
  for (const [title, kind] of sections) {
    const ofKind = assets.filter((asset) => (asset.kind ?? 'elemento') === kind)
    if (ofKind.length === 0) continue
    parts.push(`${title}:\n${ofKind.map(assetLine).join('\n')}`)
  }
  const unclassified = assets.filter((asset) => asset.kind === undefined)
  if (unclassified.length > 0 && parts.length === 0) {
    parts.push(`ASSETS:\n${unclassified.map(assetLine).join('\n')}`)
  }
  return parts.join('\n')
}

function presetList(): string {
  return PRESETS.map(
    (preset) => `- ${preset.id}: ${preset.label} (${preset.width}x${preset.height})`,
  ).join('\n')
}

export function buildPlannerMessages(
  prompt: string,
  context: PlannerContextData,
  retryError?: string,
  maxProposals = 3,
): AiMessage[] {
  const archetypes = ARCHETYPES.slice(0, Math.max(1, maxProposals))
    .map((archetype, index) => `${index + 1}. ${archetype.title}: ${archetype.text}`)
    .join('\n')
  const system = [
    'Sos el diseñador de GENAG Studio. Generás propuestas de diseño completas, profesionales y listas para editar. No hagas diseños vacíos: cada propuesta se construye por capas siguiendo la receta.',
    `Respondé ÚNICAMENTE con un JSON válido con la forma { "proposals": [...] } y hasta ${maxProposals} propuestas del mismo pedido, UNA por cada arquetipo en orden (arquetipo 1, 2, 3): tienen que diferir en fondo, composición y paleta, no solo en el color del título. Nunca repitas el mismo fondo asset entre propuestas si la lista ofrece alternativas.`,
    SPEC_CONTRACT,
    COMPOSITION_RECIPE,
    ...(context.recipe
      ? [
          `RECETA POR CATEGORÍA — ${context.recipe.name} (usá estas proporciones y este orden de capas; variá textos, paleta, fondo y héroe entre arquetipos):\n${context.recipe.prompt}`,
        ]
      : []),
    `ARQUETIPOS (una propuesta por arquetipo, en este orden):\n${archetypes}`,
    FEW_SHOT,
    `Preset preferido: ${context.presetId} (${context.presetLabel}, ${context.presetWidth}x${context.presetHeight}). Usalo salvo que el pedido pida otro tamaño o formato. Presets disponibles:\n${presetList()}`,
    `Tipografías por rol: ${context.fontRoles.map((entry) => `${entry.role} = ${entry.font}`).join('; ')}.`,
    `Animaciones permitidas (ids exactos): ${context.animationIds.join(', ')}.`,
    'Assets autorizados (copiá la url EXACTA; no inventes ninguna otra):',
    assetSections(context.assets),
  ].join('\n')

  const userParts = [`Pedido del usuario: ${prompt.trim()}`]
  if (retryError) {
    userParts.push(
      `Atención: la propuesta anterior tuvo estos problemas (${retryError}). Generá las propuestas corrigiendo esos problemas, sin cambiar la intención del pedido.`,
    )
  }

  return [
    { role: 'system', content: system },
    { role: 'user', content: userParts.join('\n') },
  ]
}

/**
 * Etapa 6B: mensajes para revisar UNA propuesta con una instrucción.
 * La spec base va completa en el prompt y se piden cambios mínimos.
 */
export function buildRevisionMessages(
  base: {
    spec: unknown
    score: { total: number; breakdown: Record<string, number>; warnings: string[] }
  },
  instruction: string,
  assets: PlannerAsset[],
  recipePrompt?: string,
): AiMessage[] {
  const lowCriteria = (
    Object.entries(base.score.breakdown) as Array<[string, number]>
  )
    .filter(([, value]) => value < 55)
    .map(([key, value]) => `${key} ${value}/100`)
    .join(', ')
  const system = [
    'Sos el diseñador de GENAG Studio. Revisás UNA propuesta existente y devolvés la spec COMPLETA revisada.',
    'Respondé ÚNICAMENTE con un JSON válido con la forma { "proposals": [ DesignSpec ] } (una sola propuesta revisada).',
    SPEC_CONTRACT,
    COMPOSITION_RECIPE,
    ...(recipePrompt ? [`RECETA POR CATEGORÍA a respetar:\n${recipePrompt}`] : []),
    'Assets autorizados (copiá la url EXACTA; los de la spec base también están permitidos aunque no estén acá):',
    assetSections(assets),
    [
      'INSTRUCCIÓN DEL USUARIO: aplicá este cambio sobre la propuesta base, con cambios mínimos al resto:',
      instruction.trim(),
      `Puntaje actual de la base: ${base.score.total}/100${lowCriteria ? ` (flojos: ${lowCriteria})` : ''}.`,
      base.score.warnings.length > 0
        ? `Advertencias actuales: ${base.score.warnings.join('; ')}`
        : '',
      'Spec base actual:',
      JSON.stringify(base.spec),
    ]
      .filter(Boolean)
      .join('\n'),
  ].join('\n')

  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content: `Revisá la propuesta base aplicando: ${instruction.trim()}`,
    },
  ]
}
