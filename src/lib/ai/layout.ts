import { z } from 'zod'
import {
  FONTS,
  createChartNode,
  createDiamondNode,
  createEllipseNode,
  createHeartNode,
  createId,
  createImageNode,
  createPage,
  createRectNode,
  createStarNode,
  createSvgNode,
  createTableNode,
  createTextNode,
  createTriangleNode,
} from '../document/factory'
import {
  pageGradientSchema,
  safeParseDocument,
  type DesignDocument,
  type GroupNode,
  type NodeAnimation,
  type Page,
  type SceneNode,
} from '../document/schema'
import { DEFAULT_PRESET, PRESETS } from '../formats'
import { MOTION_PRESETS } from '../editor/motion'
import { coverCropFor, parseSvgSize } from '../assets/image'
import { cargarLetra } from '../letras'

/**
 * GENA AI — Fase 1: compilador de especificaciones declarativas a documentos.
 *
 * Una spec describe el diseño sin píxeles absolutos: rectángulos en
 * fracciones de la página (0..1), roles tipográficos y colores (hex o
 * tokens `$paleta`). El compilador la traduce a un `DesignDocument`
 * usando las fábricas existentes, valida con Zod + `parseDocument` y
 * genera los ids localmente (el modelo nunca propone ids).
 *
 * Los assets solo pueden venir de la whitelist del contexto (o, sin
 * contexto, de rutas relativas `packs/...` servidas por la propia app).
 * Nada de esto toca el documento actual: compilar no muta el store.
 */

const hexColor = z.string().regex(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i)
const colorValue = z
  .string()
  .regex(/^(#[0-9a-f]{3,8}|\$[a-zA-Z0-9_-]{1,40})$/i)

const fraction = z.number().min(-0.25).max(1.25)
const rectSchema = z.object({
  x: fraction,
  y: fraction,
  w: z.number().min(0.005).max(1.5),
  h: z.number().min(0.005).max(1.5),
})

const ANIMATION_IDS = MOTION_PRESETS.map((preset) => preset.id) as unknown as [
  NonNullable<NodeAnimation>['preset'],
  ...NonNullable<NodeAnimation>['preset'][],
]

const animationSpecSchema = z.object({
  preset: z.enum(ANIMATION_IDS),
  delay: z.number().min(0).max(10).optional(),
  duration: z.number().min(0.1).max(10).optional(),
  intensity: z.number().min(0.2).max(3).optional(),
  repeat: z.number().int().min(1).max(5).optional(),
  direction: z.enum(['left', 'right', 'up', 'down']).optional(),
})

/**
 * Etapa 1 (calidad visual): campos que el schema/motor ya soportan y la
 * spec ahora expone. Todos opcionales: las specs viejas compilan igual.
 * Las medidas de sombra/foco/tracking van como fracción (del ancho de
 * página o del tamaño de fuente) para no depender del preset elegido.
 */
const shadowSpecSchema = z.object({
  color: colorValue,
  /** Desenfoque como fracción del ancho de página (0.03 ≈ 32px en 1080). */
  blur: z.number().min(0).max(0.2),
  offsetX: z.number().min(-0.1).max(0.1).optional(),
  offsetY: z.number().min(-0.1).max(0.1).optional(),
})

const gradientFillSpecSchema = z.object({
  from: colorValue,
  to: colorValue,
  angle: z.number().min(0).max(360),
})

const blendModeSpecSchema = z.enum([
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'soft-light', 'hard-light',
])

const filtersSpecSchema = z.object({
  brightness: z.number().min(-1).max(1).optional(),
  contrast: z.number().min(-1).max(1).optional(),
  saturation: z.number().min(-1).max(1).optional(),
  blur: z.number().min(0).max(1).optional(),
  grayscale: z.boolean().optional(),
  sepia: z.boolean().optional(),
  temperature: z.number().min(-1).max(1).optional(),
  sharpness: z.number().min(-1).max(1).optional(),
})

const focusSpecSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
})

const elemBase = {
  rect: rectSchema,
  opacity: z.number().min(0).max(1).optional(),
  animation: animationSpecSchema.optional(),
  /** Rotación en grados alrededor del centro del elemento. */
  rotation: z.number().min(-180).max(180).optional(),
  blendMode: blendModeSpecSchema.optional(),
  shadow: shadowSpecSchema.optional(),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
}

const textElementSchema = z
  .object({
    kind: z.literal('text'),
    text: z.string().min(1).max(500),
    role: z.enum(['title', 'subtitle', 'body', 'caption']).default('body'),
    color: colorValue.optional(),
    font: z
      .enum(['display', 'condensed', 'sans', 'serif', 'mono', 'elegant', 'script'])
      .optional(),
    align: z.enum(['left', 'center', 'right', 'justify']).optional(),
    weight: z.union([z.literal(400), z.literal(700)]).optional(),
    italic: z.boolean().optional(),
    stroke: colorValue.optional(),
    strokeWidth: z.number().min(0).max(50).optional(),
    /** Multiplica el tamaño del rol (1.6 = título héroe bien grande). */
    scale: z.number().min(0.5).max(2.2).optional(),
    /** Espaciado entre letras como fracción del tamaño de fuente. */
    tracking: z.number().min(-0.05).max(0.5).optional(),
    lineHeight: z.number().min(0.9).max(1.8).optional(),
    underline: z.boolean().optional(),
    /** Resaltado detrás del texto (badge sin rect aparte). */
    highlight: colorValue.optional(),
    /** Radio del arco como fracción del ancho de página (texto curvo). */
    curve: z.number().min(0.15).max(1.5).optional(),
    vertical: z.boolean().optional(),
    /** Degradado de relleno de las letras. */
    gradient: gradientFillSpecSchema.optional(),
    /** Foto de la whitelist que rellena las letras (solo títulos cortos). */
    fillImage: z.string().min(1).max(4000).optional(),
    ...elemBase,
  })
  .refine((value) => !(value.curve !== undefined && value.vertical === true), {
    message: 'curve y vertical no pueden ir juntos',
  })

const imageElementSchema = z
  .object({
    kind: z.literal('image'),
    asset: z.string().min(1).max(4000),
    frame: z.enum(['rect', 'circle', 'star', 'heart', 'triangle']).optional(),
    radius: z.number().min(0).max(2000).optional(),
    fit: z.enum(['cover', 'contain']).optional(),
    /** Punto focal del recorte cover (0..1; ej. x=0.2 deja el sujeto a la izquierda). */
    focus: focusSpecSchema.optional(),
    filters: filtersSpecSchema.optional(),
    /**
     * Etapa 4: máscara SVG de la whitelist (`*_mascara.svg`). El
     * compilador extrae su trazado y lo guarda como `clipPathData`.
     * Solo para fotos opacas (JPG): nunca stickers PNG ni SVG.
     */
    mask: z.string().min(1).max(4000).optional(),
    ...elemBase,
  })
  .refine((value) => !(value.mask !== undefined && value.frame && value.frame !== 'rect'), {
    message: 'mask y frame no pueden ir juntos',
  })
  .refine(
    (value) => {
      if (value.mask === undefined) return true
      const asset = value.asset.split('?')[0]!.toLowerCase()
      return asset.endsWith('.jpg') || asset.endsWith('.jpeg') || asset.startsWith('data:image/jpeg')
    },
    { message: 'mask solo se usa con fotos JPG (no PNG ni SVG)' },
  )

const shapeElementSchema = z.object({
  kind: z.literal('shape'),
  shape: z.enum(['rect', 'ellipse', 'star', 'triangle', 'heart', 'diamond']),
  fill: colorValue,
  stroke: colorValue.optional(),
  strokeWidth: z.number().min(0).max(100).optional(),
  radius: z.number().min(0).max(2000).optional(),
  gradient: gradientFillSpecSchema.optional(),
  ...elemBase,
})

const svgElementSchema = z.object({
  kind: z.literal('svg'),
  asset: z.string().min(1).max(4000),
  color: colorValue.optional(),
  ...elemBase,
})

const tableElementSchema = z.object({
  kind: z.literal('table'),
  rows: z.number().int().min(1).max(12),
  cols: z.number().int().min(1).max(8),
  cells: z.array(z.string().max(200)).max(96),
  headerFill: colorValue.optional(),
  cellFill: colorValue.optional(),
  textColor: colorValue.optional(),
  fontSize: z.number().min(8).max(200).optional(),
  ...elemBase,
})

const chartElementSchema = z.object({
  kind: z.literal('chart'),
  labels: z.array(z.string().max(40)).min(1).max(8),
  values: z.array(z.number().min(0).max(1_000_000)).min(1).max(8),
  barColor: colorValue.optional(),
  textColor: colorValue.optional(),
  fontSize: z.number().min(8).max(200).optional(),
  ...elemBase,
})

/** Elementos que pueden ir sueltos o como hijos de un grupo (Etapa 4). */
const leafElementSchema = z.discriminatedUnion('kind', [
  textElementSchema,
  imageElementSchema,
  shapeElementSchema,
  svgElementSchema,
  tableElementSchema,
  chartElementSchema,
])

/**
 * Grupo semántico (píldora+texto, monograma, tarjeta de producto…).
 * Sin rect ni rotación propios: la caja es la unión de los hijos y la
 * rotación va horneada en cada hijo, igual que en el editor. Profundidad
 * 1 a propósito: nada de grupos dentro de grupos en la spec del modelo.
 */
const groupElementSchema = z.object({
  kind: z.literal('group'),
  children: z.array(leafElementSchema).min(2).max(6),
  opacity: z.number().min(0).max(1).optional(),
  blendMode: blendModeSpecSchema.optional(),
  animation: animationSpecSchema.optional(),
})

export const elementSpecSchema = z.discriminatedUnion('kind', [
  textElementSchema,
  imageElementSchema,
  shapeElementSchema,
  svgElementSchema,
  tableElementSchema,
  chartElementSchema,
  groupElementSchema,
])

const backgroundSchema = z.union([
  z.object({ color: hexColor }),
  z.object({ gradient: pageGradientSchema }),
  z.object({
    asset: z.string().min(1).max(4000),
    focus: focusSpecSchema.optional(),
    filters: filtersSpecSchema.optional(),
  }),
])

export const designSpecSchema = z.object({
  name: z.string().min(1).max(120),
  presetId: z.string().min(1).max(60).optional(),
  width: z.number().int().min(16).max(20_000).optional(),
  height: z.number().int().min(16).max(20_000).optional(),
  background: backgroundSchema.optional(),
  palette: z.record(z.string().max(40), hexColor).optional(),
  pages: z
    .array(
      z
        .object({ elements: z.array(elementSpecSchema).max(120) })
        .refine(
          (page) => page.elements.filter((el) => el.kind === 'group').length <= 6,
          { message: 'máximo 6 grupos por página' },
        ),
    )
    .min(1)
    .max(20),
})

export type DesignSpec = z.infer<typeof designSpecSchema>
export type ElementSpec = z.infer<typeof elementSpecSchema>

export type AssetBox = readonly [number, number, number, number]

export type CompileContext = {
  /** URLs autorizadas tal como vienen en la spec (relativas `packs/...`). */
  allowedAssets?: ReadonlySet<string> | readonly string[]
  /** Mide una imagen (ancho/alto reales). Por defecto mide en el navegador. */
  measureImage?: (url: string) => Promise<{ width: number; height: number } | null>
  /** Lee el texto de un SVG. Por defecto `fetch`. */
  fetchText?: (url: string) => Promise<string>
  baseUrl?: string
  /**
   * Etapa 5A: mide el ancho en px de un texto con una fuente CSS dada.
   * Si falta, se mide en el navegador con canvas (fuentes cargadas).
   * Sin medición disponible el texto queda tal cual (compatibilidad).
   */
  measureText?: (text: string, fontCss: string, letterSpacingPx: number) => number
  /**
   * Etapa 6A: caja del sujeto visible dentro del asset [x0,y0,x1,y1]
   * como fracción del lienzo. El compilador recorta los márgenes
   * transparentes antes del contain/cover para que el héroe se agrande.
   */
  assetBoxes?: ReadonlyMap<string, AssetBox> | Record<string, AssetBox>
}

export type CompileResult =
  | { ok: true; doc: DesignDocument; warnings: string[] }
  | { ok: false; errors: string[] }

type AnimationSpec = z.infer<typeof animationSpecSchema>
type RectSpec = z.infer<typeof rectSchema>

const FALLBACK_SIZE = { width: 1000, height: 800 }

type FontSlot = 'display' | 'condensed' | 'sans' | 'serif' | 'mono' | 'elegant' | 'script'

const roleFontValue = (font: FontSlot): string => {
  // Las del bloque FONTS se resuelven por etiqueta (incluye Bebas Neue).
  const bundled: Partial<Record<FontSlot, string>> = {
    display: 'Anton',
    condensed: 'Bebas Neue',
    sans: 'Montserrat',
    serif: 'Georgia',
    mono: 'Courier',
  }
  const bundledLabel = bundled[font]
  if (bundledLabel) {
    return FONTS.find((entry) => entry.label === bundledLabel)?.value ?? 'Montserrat, system-ui, sans-serif'
  }
  // Elegante/manuscrita: existen en el catálogo on-demand (peso 400).
  return font === 'elegant' ? "'Playfair', Georgia, serif" : "'Caveat', cursive"
}

const ROLE_SIZE: Record<'title' | 'subtitle' | 'body' | 'caption', number> = {
  title: 0.085,
  subtitle: 0.045,
  body: 0.028,
  caption: 0.02,
}

const measureCache = new Map<string, Promise<{ width: number; height: number } | null>>()

function defaultMeasureImage(url: string): Promise<{ width: number; height: number } | null> {
  const cached = measureCache.get(url)
  if (cached) return cached
  const promise = (async () => {
    if (typeof Image === 'undefined') return null
    try {
      const image = new Image()
      image.crossOrigin = 'anonymous'
      image.src = url
      await image.decode()
      return { width: image.naturalWidth, height: image.naturalHeight }
    } catch {
      return null
    }
  })()
  measureCache.set(url, promise)
  return promise
}

function normalizeKey(url: string, base: string): string {
  let key = url
  if (base && key.startsWith(base)) key = key.slice(base.length)
  if (key.startsWith('/')) key = key.slice(1)
  return key
}

type ResolvedAsset = { ok: true; src: string } | { ok: false; error: string }

/**
 * Autoriza un asset contra la whitelist del contexto. Sin whitelist, solo
 * se aceptan rutas servidas por la propia app (`packs/...`) o data URLs
 * de imagen: nunca URLs externas ni rutas con `..`.
 */
function resolveAsset(
  asset: string,
  allowed: ReadonlySet<string> | null,
  base: string,
): ResolvedAsset {
  const key = normalizeKey(asset, base)
  if (allowed) {
    return allowed.has(key) || allowed.has(asset)
      ? { ok: true, src: asset.startsWith('http') || asset.startsWith('data:') ? asset : `${base}${key}` }
      : { ok: false, error: `Asset no autorizado: ${asset}` }
  }
  if (asset.startsWith('data:image/')) return { ok: true, src: asset }
  if (asset.includes('..')) return { ok: false, error: `Asset no autorizado: ${asset}` }
  if (key.startsWith('packs/')) return { ok: true, src: `${base}${key}` }
  return { ok: false, error: `Asset no autorizado: ${asset}` }
}

function resolveColor(
  value: string | undefined,
  palette: Record<string, string> | undefined,
): string | undefined {
  if (!value) return undefined
  if (value.startsWith('$')) return palette?.[value.slice(1)]
  return value
}

/** Recorte cover con punto focal: la ventana visible se ubica según el foco. */
function coverCropWithFocus(
  boxWidth: number,
  boxHeight: number,
  srcWidth: number,
  srcHeight: number,
  focus: { x: number; y: number },
) {
  const boxAspect = boxWidth / Math.max(1, boxHeight)
  const srcAspect = srcWidth / Math.max(1, srcHeight)
  const visibleW = Math.min(1, boxAspect / srcAspect)
  const visibleH = Math.min(1, srcAspect / boxAspect)
  const clamp01 = (v: number, hi: number) => Math.min(hi, Math.max(0, v))
  const left = clamp01(focus.x - visibleW / 2, 1 - visibleW)
  const top = clamp01(focus.y - visibleH / 2, 1 - visibleH)
  return { left, top, right: 1 - visibleW - left, bottom: 1 - visibleH - top }
}

function animationOf(spec: AnimationSpec | undefined): NodeAnimation {
  if (!spec) return undefined
  return {
    preset: spec.preset,
    delay: spec.delay ?? 0,
    duration: spec.duration ?? 0.6,
    ...(spec.intensity !== undefined ? { intensity: spec.intensity } : {}),
    ...(spec.repeat !== undefined ? { repeat: spec.repeat } : {}),
    ...(spec.direction !== undefined ? { direction: spec.direction } : {}),
  }
}

type CompileState = {
  allowed: ReadonlySet<string> | null
  measure: (url: string) => Promise<{ width: number; height: number } | null>
  fetchText: (url: string) => Promise<string>
  base: string
  palette?: Record<string, string>
  warnings: string[]
  errors: string[]
  /** Etapa 5A: medición de texto inyectada (tests) o undefined = canvas. */
  measureText?: CompileContext['measureText']
  /** Etapa 6A: cajas de sujeto por URL. */
  assetBoxes?: Map<string, AssetBox>
  textMeasureCache: Map<string, number | undefined>
}

type ShadowSpec = z.infer<typeof shadowSpecSchema>
type GradientFillSpec = z.infer<typeof gradientFillSpecSchema>

/** Resuelve un color de campo nuevo avisando si el token no existe. */
function resolveColorWarn(
  value: string | undefined,
  palette: Record<string, string> | undefined,
  fallback: string,
  warnings: string[],
): string {
  const resolved = resolveColor(value, palette)
  if (resolved) return resolved
  if (value?.startsWith('$')) warnings.push(`Token de paleta no definido: ${value}`)
  return fallback
}

function shadowOf(
  spec: ShadowSpec | undefined,
  page: Page,
  state: CompileState,
): { color: string; blur: number; offsetX: number; offsetY: number } | undefined {
  if (!spec) return undefined
  const round = Math.round
  return {
    color: resolveColorWarn(spec.color, state.palette, '#000000', state.warnings),
    blur: round(spec.blur * page.width),
    offsetX: round((spec.offsetX ?? 0) * page.width),
    offsetY: round((spec.offsetY ?? 0) * page.width),
  }
}

function gradientFillOf(spec: GradientFillSpec | undefined, state: CompileState) {
  if (!spec) return undefined
  return {
    stops: [
      { offset: 0, color: resolveColorWarn(spec.from, state.palette, '#111827', state.warnings) },
      { offset: 1, color: resolveColorWarn(spec.to, state.palette, '#7c5cff', state.warnings) },
    ],
    angle: spec.angle,
  }
}

/** Elementos sin grupo: los únicos que reciben campos comunes de Etapa 1. */
type LeafElementSpec = Exclude<ElementSpec, { kind: 'group' }>

function applyCommon(node: SceneNode, element: LeafElementSpec, page: Page, state: CompileState) {
  if (element.opacity !== undefined) node.opacity = element.opacity
  const animation = animationOf(element.animation)
  if (animation !== undefined) node.animation = animation
  if (element.rotation !== undefined) node.rotation = (node.rotation ?? 0) + element.rotation
  if (element.blendMode !== undefined) node.blendMode = element.blendMode
  if (element.flipX !== undefined) node.flipX = element.flipX
  if (element.flipY !== undefined) node.flipY = element.flipY
  const shadow = shadowOf(element.shadow, page, state)
  if (shadow) (node as { shadow?: typeof shadow }).shadow = shadow
}

function rectPx(rect: RectSpec, page: Page) {
  return {
    x: Math.round(rect.x * page.width),
    y: Math.round(rect.y * page.height),
    w: Math.max(1, Math.round(rect.w * page.width)),
    h: Math.max(1, Math.round(rect.h * page.height)),
  }
}

function normalizeAssetBoxes(
  input: CompileContext['assetBoxes'],
): Map<string, AssetBox> | undefined {
  if (!input) return undefined
  const map = new Map<string, AssetBox>()
  const entries = input instanceof Map ? input.entries() : Object.entries(input)
  for (const [key, box] of entries) map.set(key, box)
  return map
}

function lookupAssetBox(
  state: CompileState,
  asset: string,
  resolvedSrc: string,
): AssetBox | undefined {
  const boxes = state.assetBoxes
  if (!boxes) return undefined
  const keys = [
    asset,
    resolvedSrc,
    resolvedSrc.replace(/^\//, ''),
    resolvedSrc.includes('/packs/') ? `packs/${resolvedSrc.split('/packs/').slice(1).join('/packs/')}` : resolvedSrc,
  ]
  for (const key of keys) {
    const box = boxes.get(key)
    if (box) return box
  }
  return undefined
}

let measureCanvas: CanvasRenderingContext2D | null | undefined

/** Ancho en px de un texto; undefined si no se puede medir en este entorno. */
async function measureTextWidth(
  state: CompileState,
  text: string,
  fontFamily: string,
  fontSize: number,
  weight: number,
  style: string,
  letterSpacingPx: number,
): Promise<number | undefined> {
  const fontCss = `${style} ${weight} ${fontSize}px ${fontFamily}`
  const cacheKey = `${fontCss}|${letterSpacingPx}|${text}`
  if (state.textMeasureCache.has(cacheKey)) return state.textMeasureCache.get(cacheKey)
  let result: number | undefined
  if (state.measureText) {
    result = state.measureText(text, fontCss, letterSpacingPx)
  } else if (typeof document !== 'undefined') {
    try {
      await cargarLetra(fontFamily).catch(() => undefined)
      if (measureCanvas === undefined) {
        measureCanvas =
          document.createElement('canvas').getContext('2d') ?? null
      }
      if (measureCanvas) {
        measureCanvas.font = fontCss
        result =
          measureCanvas.measureText(text).width +
          letterSpacingPx * Math.max(0, text.length - 1)
      }
    } catch {
      result = undefined
    }
  }
  state.textMeasureCache.set(cacheKey, result)
  return result
}

/**
 * Etapa 5A: encoge la fuente (piso 55%) hasta que el texto entre en las
 * líneas que permite el rect. Sin medición disponible devuelve el tamaño.
 */
async function fittedFontSize(
  state: CompileState,
  text: string,
  rectW: number,
  rectH: number,
  fontFamily: string,
  weight: number,
  style: string,
  trackingFraction: number,
  lineHeight: number,
  initialSize: number,
): Promise<number> {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return initialSize
  let size = initialSize
  for (let attempt = 0; attempt < 4; attempt++) {
    const letterSpacingPx = Math.round(trackingFraction * size)
    const spaceWidth =
      (await measureTextWidth(state, ' ', fontFamily, size, weight, style, letterSpacingPx)) ??
      size * 0.3
    let lines = 1
    let lineWidth = 0
    let measurable = true
    for (const word of words) {
      const wordWidth = await measureTextWidth(
        state, word, fontFamily, size, weight, style, letterSpacingPx,
      )
      if (wordWidth === undefined) {
        measurable = false
        break
      }
      const next = lineWidth === 0 ? wordWidth : lineWidth + spaceWidth + wordWidth
      if (next > rectW && lineWidth > 0) {
        lines += 1
        lineWidth = wordWidth
      } else {
        lineWidth = next
      }
    }
    if (!measurable) return size
    const allowedLines = Math.max(1, Math.floor(rectH / Math.max(1, size * lineHeight)))
    if (lines <= allowedLines) return size
    const floor = Math.max(8, Math.round(initialSize * 0.55))
    const nextSize = Math.max(floor, Math.round(size * 0.85))
    if (nextSize === size) return size
    size = nextSize
  }
  return size
}

async function compileElement(
  element: ElementSpec,
  page: Page,
  state: CompileState,
): Promise<SceneNode | null> {
  // Etapa 4: grupo semántico. Los hijos se compilan igual que sueltos
  // (coordenadas de página horneadas) y la caja es su unión, como en store.
  if (element.kind === 'group') {
    const children: SceneNode[] = []
    for (const child of element.children) {
      const compiled = await compileElement(child, page, state)
      if (compiled) children.push(compiled)
    }
    if (children.length < 2) return null
    const x = Math.min(...children.map((child) => child.x))
    const y = Math.min(...children.map((child) => child.y))
    const right = Math.max(...children.map((child) => child.x + child.width))
    const bottom = Math.max(...children.map((child) => child.y + child.height))
    const animation = animationOf(element.animation)
    const group: GroupNode = {
      id: createId('g'),
      type: 'group',
      x,
      y,
      width: Math.max(1, right - x),
      height: Math.max(1, bottom - y),
      rotation: 0,
      opacity: element.opacity ?? 1,
      locked: false,
      visible: true,
      children,
      ...(element.blendMode ? { blendMode: element.blendMode } : {}),
      ...(animation ? { animation } : {}),
    }
    return group
  }

  const { x, y, w, h } = rectPx(element.rect, page)

  switch (element.kind) {
    case 'text': {
      const node = createTextNode(page, element.text)
      const initialFontSize = Math.min(
        500,
        Math.max(8, Math.round(page.width * ROLE_SIZE[element.role] * (element.scale ?? 1))),
      )
      const fontFamily = roleFontValue(element.font ?? (element.role === 'title' ? 'display' : 'sans'))
      const fontWeight = element.weight ?? (element.role === 'title' || element.role === 'subtitle' ? 700 : 400)
      const fontStyle = element.italic ? 'italic' : 'normal'
      const effectiveLineHeight = element.lineHeight ?? node.lineHeight
      // Etapa 5A: sin curva/vertical (el ajuste por líneas no aplica ahí).
      const fontSize =
        element.curve !== undefined || element.vertical === true
          ? initialFontSize
          : await fittedFontSize(
              state,
              element.text,
              w,
              h,
              fontFamily,
              fontWeight,
              fontStyle,
              element.tracking ?? 0,
              effectiveLineHeight,
              initialFontSize,
            )
      if (fontSize < initialFontSize) {
        state.warnings.push(
          `Texto ajustado para entrar en su caja: "${element.text.slice(0, 28)}"`,
        )
      }
      node.x = x
      node.y = y
      node.width = w
      node.height = Math.max(Math.round(fontSize * 1.3), h)
      node.fontSize = fontSize
      node.fontFamily = fontFamily
      node.fill = resolveColor(element.color, state.palette) ?? '#111827'
      node.stroke = resolveColor(element.stroke, state.palette) ?? node.fill
      node.strokeWidth = element.strokeWidth ?? 0
      node.fontWeight = fontWeight
      node.textAlign = element.align ?? (element.role === 'body' || element.role === 'caption' ? 'left' : 'center')
      node.fontStyle = fontStyle
      if (element.tracking !== undefined) {
        node.letterSpacing = Math.round(element.tracking * fontSize)
      }
      if (element.lineHeight !== undefined) node.lineHeight = element.lineHeight
      if (element.underline !== undefined) node.underline = element.underline
      if (element.highlight !== undefined) {
        node.textBackground = resolveColorWarn(element.highlight, state.palette, node.fill, state.warnings)
      }
      if (element.curve !== undefined) {
        node.textCurve = { radius: Math.min(2000, Math.max(40, Math.round(element.curve * page.width))) }
      }
      if (element.vertical === true) node.textVertical = true
      const textGradient = gradientFillOf(element.gradient, state)
      if (textGradient) node.fillGradient = textGradient
      if (element.fillImage !== undefined) {
        const resolved = resolveAsset(element.fillImage, state.allowed, state.base)
        if (!resolved.ok) {
          state.errors.push(resolved.error)
        } else {
          // Warm-up: medir la foto ya la baja al caché del navegador; el
          // motor la usa como patrón y re-renderiza al cargarla.
          void state.measure(resolved.src)
          node.fillImageSrc = resolved.src
        }
      }
      applyCommon(node, element, page, state)
      return node
    }

    case 'image': {
      const resolved = resolveAsset(element.asset, state.allowed, state.base)
      if (!resolved.ok) {
        state.errors.push(resolved.error)
        return null
      }
      const measured = await state.measure(resolved.src)
      const natural = measured ?? FALLBACK_SIZE
      if (!measured) {
        state.warnings.push(`Sin medida real para ${element.asset}: se usó ${FALLBACK_SIZE.width}×${FALLBACK_SIZE.height}`)
      }
      const node = createImageNode(page, resolved.src, Math.max(1, natural.width), Math.max(1, natural.height))
      // Etapa 6A: recortar los márgenes transparentes a la caja del sujeto.
      const subjectBox = lookupAssetBox(state, element.asset, resolved.src)
      let subjectCrop: { left: number; top: number; right: number; bottom: number } | undefined
      let effW = natural.width
      let effH = natural.height
      if (subjectBox) {
        const pad = 0.02
        const left = Math.max(0, subjectBox[0] - pad)
        const top = Math.max(0, subjectBox[1] - pad)
        const right = Math.max(0, 1 - Math.min(1, subjectBox[2] + pad))
        const bottom = Math.max(0, 1 - Math.min(1, subjectBox[3] + pad))
        if (1 - left - right < 0.96 || 1 - top - bottom < 0.96) {
          subjectCrop = { left, top, right, bottom }
          effW = Math.max(1, Math.round(natural.width * (1 - left - right)))
          effH = Math.max(1, Math.round(natural.height * (1 - top - bottom)))
        }
      }
      const fit = element.fit ?? 'cover'
      if (fit === 'contain') {
        const scale = Math.min(w / effW, h / effH)
        const fitW = Math.max(1, Math.round(effW * scale))
        const fitH = Math.max(1, Math.round(effH * scale))
        node.x = Math.round(x + (w - fitW) / 2)
        node.y = Math.round(y + (h - fitH) / 2)
        node.width = fitW
        node.height = fitH
        if (subjectCrop) node.crop = subjectCrop
      } else {
        node.x = x
        node.y = y
        node.width = w
        node.height = h
        const innerCrop = element.focus
          ? coverCropWithFocus(w, h, effW, effH, element.focus)
          : coverCropFor(w, h, effW, effH)
        node.crop = subjectCrop
          ? {
              left: subjectCrop.left + innerCrop.left * (1 - subjectCrop.left - subjectCrop.right),
              top: subjectCrop.top + innerCrop.top * (1 - subjectCrop.top - subjectCrop.bottom),
              right: subjectCrop.right + innerCrop.right * (1 - subjectCrop.left - subjectCrop.right),
              bottom: subjectCrop.bottom + innerCrop.bottom * (1 - subjectCrop.top - subjectCrop.bottom),
            }
          : innerCrop
      }
      if (element.frame && element.frame !== 'rect') node.frameShape = element.frame
      if (element.radius !== undefined) node.radius = element.radius
      if (element.filters) node.filters = { ...element.filters }
      if (element.mask !== undefined) {
        const resolvedMask = resolveAsset(element.mask, state.allowed, state.base)
        if (!resolvedMask.ok) {
          state.errors.push(resolvedMask.error)
          return null
        }
        let maskText: string
        try {
          maskText = await state.fetchText(resolvedMask.src)
        } catch {
          state.errors.push(`No se pudo leer la máscara: ${element.mask}`)
          return null
        }
        const pathData =
          maskText.match(/<path\b[^>]*\bd="([^"]+)"/i)?.[1] ??
          maskText.match(/<path\b[^>]*\bd='([^']+)'/i)?.[1]
        if (!pathData) {
          state.errors.push(`La máscara no tiene un trazado utilizable: ${element.mask}`)
          return null
        }
        node.clipPathData = pathData
      }
      applyCommon(node, element, page, state)
      return node
    }

    case 'shape': {
      const fill = resolveColor(element.fill, state.palette) ?? '#7c5cff'
      const stroke = resolveColor(element.stroke, state.palette) ?? '#111827'
      let node: SceneNode
      switch (element.shape) {
        case 'rect': {
          const rect = createRectNode(page)
          rect.fill = fill
          rect.stroke = stroke
          rect.strokeWidth = element.strokeWidth ?? 0
          rect.radius = element.radius ?? 0
          node = rect
          break
        }
        case 'ellipse': {
          const ellipse = createEllipseNode(page)
          ellipse.fill = fill
          ellipse.stroke = stroke
          ellipse.strokeWidth = element.strokeWidth ?? 0
          node = ellipse
          break
        }
        case 'star': {
          const star = createStarNode(page)
          star.fill = fill
          star.stroke = stroke
          star.strokeWidth = element.strokeWidth ?? 0
          node = star
          break
        }
        case 'triangle': {
          const triangle = createTriangleNode(page)
          triangle.fill = fill
          triangle.stroke = stroke
          triangle.strokeWidth = element.strokeWidth ?? 0
          node = triangle
          break
        }
        case 'heart': {
          const heart = createHeartNode(page)
          heart.fill = fill
          heart.stroke = stroke
          heart.strokeWidth = element.strokeWidth ?? 0
          node = heart
          break
        }
        default: {
          const diamond = createDiamondNode(page)
          diamond.fill = fill
          diamond.stroke = stroke
          diamond.strokeWidth = element.strokeWidth ?? 0
          node = diamond
          break
        }
      }
      node.x = x
      node.y = y
      node.width = w
      node.height = h
      const shapeGradient = gradientFillOf(element.gradient, state)
      if (shapeGradient) {
        ;(node as { fillGradient?: typeof shapeGradient }).fillGradient = shapeGradient
      }
      applyCommon(node, element, page, state)
      return node
    }

    case 'svg': {
      const resolved = resolveAsset(element.asset, state.allowed, state.base)
      if (!resolved.ok) {
        state.errors.push(resolved.error)
        return null
      }
      let text: string
      try {
        text = await state.fetchText(resolved.src)
      } catch {
        state.errors.push(`No se pudo leer el SVG: ${element.asset}`)
        return null
      }
      const size = parseSvgSize(text)
      const node = createSvgNode(page, text, size.width, size.height)
      node.x = x
      node.y = y
      node.width = w
      node.height = h
      const color = resolveColor(element.color, state.palette)
      if (color) node.color = color
      applyCommon(node, element, page, state)
      return node
    }

    case 'table': {
      const node = createTableNode(page)
      node.x = x
      node.y = y
      node.width = w
      node.height = h
      node.rows = element.rows
      node.cols = element.cols
      node.cells = Array.from({ length: element.rows * element.cols }, (_, i) => element.cells[i] ?? '')
      const headerFill = resolveColor(element.headerFill, state.palette)
      if (headerFill) node.headerFill = headerFill
      const cellFill = resolveColor(element.cellFill, state.palette)
      if (cellFill) node.cellFill = cellFill
      const textColor = resolveColor(element.textColor, state.palette)
      if (textColor) node.textColor = textColor
      if (element.fontSize !== undefined) node.fontSize = element.fontSize
      applyCommon(node, element, page, state)
      return node
    }

    case 'chart': {
      const node = createChartNode(page)
      const count = Math.max(1, Math.min(element.labels.length, element.values.length, 8))
      node.x = x
      node.y = y
      node.width = w
      node.height = h
      node.labels = element.labels.slice(0, count)
      node.values = element.values.slice(0, count)
      const barColor = resolveColor(element.barColor, state.palette)
      if (barColor) node.barColor = barColor
      const textColor = resolveColor(element.textColor, state.palette)
      if (textColor) node.textColor = textColor
      if (element.fontSize !== undefined) node.fontSize = element.fontSize
      applyCommon(node, element, page, state)
      return node
    }
  }
}

/**
 * Compila una especificación declarativa a un `DesignDocument` válido.
 * No toca el store ni el documento actual: devuelve el documento listo
 * para previsualizar o insertar (con `addPage`).
 */
export async function compileDesign(
  rawSpec: unknown,
  ctx?: CompileContext,
): Promise<CompileResult> {
  const parsed = designSpecSchema.safeParse(rawSpec)
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join('.') || 'spec'}: ${issue.message}`,
      ),
    }
  }
  const spec = parsed.data

  let width: number
  let height: number
  if (spec.presetId) {
    const preset = PRESETS.find((entry) => entry.id === spec.presetId)
    if (!preset) return { ok: false, errors: [`Preset desconocido: ${spec.presetId}`] }
    width = preset.width
    height = preset.height
  } else if (spec.width !== undefined && spec.height !== undefined) {
    width = spec.width
    height = spec.height
  } else if (spec.width !== undefined || spec.height !== undefined) {
    return { ok: false, errors: ['Ancho y alto personalizados deben venir juntos'] }
  } else {
    width = DEFAULT_PRESET.width
    height = DEFAULT_PRESET.height
  }

  const base = ctx?.baseUrl ?? import.meta.env.BASE_URL ?? '/'
  const state: CompileState = {
    allowed: ctx?.allowedAssets ? new Set(ctx.allowedAssets) : null,
    measure: ctx?.measureImage ?? defaultMeasureImage,
    fetchText:
      ctx?.fetchText ??
      (async (url: string) => {
        const response = await fetch(url)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.text()
      }),
    base: base.endsWith('/') ? base : `${base}/`,
    palette: spec.palette,
    warnings: [],
    errors: [],
    measureText: ctx?.measureText,
    assetBoxes: normalizeAssetBoxes(ctx?.assetBoxes),
    textMeasureCache: new Map(),
  }

  const background = spec.background ?? { color: '#ffffff' }

  const pages: Page[] = []
  for (const pageSpec of spec.pages) {
    const page = createPage({ width, height })
    const nodes: SceneNode[] = []

    if ('asset' in background) {
      const resolved = resolveAsset(background.asset, state.allowed, state.base)
      if (!resolved.ok) {
        state.errors.push(resolved.error)
      } else {
        // Medir la foto real y recortar cover: antes se estiraba a la página.
        const measured = await state.measure(resolved.src)
        const natural = measured ?? { width, height }
        if (!measured) {
          state.warnings.push(`Sin medida real para el fondo ${background.asset}: se estiró a la página`)
        }
        const bgNode = createImageNode(page, resolved.src, natural.width, natural.height)
        bgNode.x = 0
        bgNode.y = 0
        bgNode.width = width
        bgNode.height = height
        bgNode.naturalWidth = natural.width
        bgNode.naturalHeight = natural.height
        bgNode.crop = background.focus
          ? coverCropWithFocus(width, height, natural.width, natural.height, background.focus)
          : coverCropFor(width, height, natural.width, natural.height)
        if (background.filters) bgNode.filters = { ...background.filters }
        bgNode.locked = true
        nodes.push(bgNode)
      }
    } else if ('gradient' in background) {
      page.background = background.gradient.from
      page.gradient = background.gradient
    } else {
      page.background = background.color
    }

    for (const element of pageSpec.elements) {
      const node = await compileElement(element, page, state)
      if (node) nodes.push(node)
    }
    if (state.errors.length > 0) return { ok: false, errors: state.errors }
    page.nodes = nodes
    pages.push(page)
  }

  const checked = safeParseDocument({
    version: 1,
    id: createId('d'),
    name: spec.name,
    pages,
  })
  if (!checked.ok) {
    return { ok: false, errors: [`Documento inválido: ${checked.error}`] }
  }
  return { ok: true, doc: checked.document, warnings: state.warnings }
}
