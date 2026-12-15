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
  type NodeAnimation,
  type Page,
  type SceneNode,
} from '../document/schema'
import { DEFAULT_PRESET, PRESETS } from '../formats'
import { MOTION_PRESETS } from '../editor/motion'
import { coverCropFor, parseSvgSize } from '../assets/image'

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

const elemBase = {
  rect: rectSchema,
  opacity: z.number().min(0).max(1).optional(),
  animation: animationSpecSchema.optional(),
}

const textElementSchema = z.object({
  kind: z.literal('text'),
  text: z.string().min(1).max(500),
  role: z.enum(['title', 'subtitle', 'body', 'caption']).default('body'),
  color: colorValue.optional(),
  font: z.enum(['display', 'sans', 'serif', 'mono']).optional(),
  align: z.enum(['left', 'center', 'right', 'justify']).optional(),
  weight: z.union([z.literal(400), z.literal(700)]).optional(),
  italic: z.boolean().optional(),
  stroke: colorValue.optional(),
  strokeWidth: z.number().min(0).max(50).optional(),
  ...elemBase,
})

const imageElementSchema = z.object({
  kind: z.literal('image'),
  asset: z.string().min(1).max(4000),
  frame: z.enum(['rect', 'circle', 'star', 'heart', 'triangle']).optional(),
  radius: z.number().min(0).max(2000).optional(),
  fit: z.enum(['cover', 'contain']).optional(),
  ...elemBase,
})

const shapeElementSchema = z.object({
  kind: z.literal('shape'),
  shape: z.enum(['rect', 'ellipse', 'star', 'triangle', 'heart', 'diamond']),
  fill: colorValue,
  stroke: colorValue.optional(),
  strokeWidth: z.number().min(0).max(100).optional(),
  radius: z.number().min(0).max(2000).optional(),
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

export const elementSpecSchema = z.discriminatedUnion('kind', [
  textElementSchema,
  imageElementSchema,
  shapeElementSchema,
  svgElementSchema,
  tableElementSchema,
  chartElementSchema,
])

const backgroundSchema = z.union([
  z.object({ color: hexColor }),
  z.object({ gradient: pageGradientSchema }),
  z.object({ asset: z.string().min(1).max(4000) }),
])

export const designSpecSchema = z.object({
  name: z.string().min(1).max(120),
  presetId: z.string().min(1).max(60).optional(),
  width: z.number().int().min(16).max(20_000).optional(),
  height: z.number().int().min(16).max(20_000).optional(),
  background: backgroundSchema.optional(),
  palette: z.record(z.string().max(40), hexColor).optional(),
  pages: z
    .array(z.object({ elements: z.array(elementSpecSchema).max(120) }))
    .min(1)
    .max(20),
})

export type DesignSpec = z.infer<typeof designSpecSchema>
export type ElementSpec = z.infer<typeof elementSpecSchema>

export type CompileContext = {
  /** URLs autorizadas tal como vienen en la spec (relativas `packs/...`). */
  allowedAssets?: ReadonlySet<string> | readonly string[]
  /** Mide una imagen (ancho/alto reales). Por defecto mide en el navegador. */
  measureImage?: (url: string) => Promise<{ width: number; height: number } | null>
  /** Lee el texto de un SVG. Por defecto `fetch`. */
  fetchText?: (url: string) => Promise<string>
  baseUrl?: string
}

export type CompileResult =
  | { ok: true; doc: DesignDocument; warnings: string[] }
  | { ok: false; errors: string[] }

type AnimationSpec = z.infer<typeof animationSpecSchema>
type RectSpec = z.infer<typeof rectSchema>

const FALLBACK_SIZE = { width: 1000, height: 800 }

const roleFontValue = (font: 'display' | 'sans' | 'serif' | 'mono'): string => {
  const label =
    font === 'display' ? 'Anton' : font === 'serif' ? 'Georgia' : font === 'mono' ? 'Courier' : 'Montserrat'
  return FONTS.find((entry) => entry.label === label)?.value ?? 'Montserrat, system-ui, sans-serif'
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
}

function applyCommon(node: SceneNode, element: ElementSpec) {
  if (element.opacity !== undefined) node.opacity = element.opacity
  const animation = animationOf(element.animation)
  if (animation !== undefined) node.animation = animation
}

function rectPx(rect: RectSpec, page: Page) {
  return {
    x: Math.round(rect.x * page.width),
    y: Math.round(rect.y * page.height),
    w: Math.max(1, Math.round(rect.w * page.width)),
    h: Math.max(1, Math.round(rect.h * page.height)),
  }
}

async function compileElement(
  element: ElementSpec,
  page: Page,
  state: CompileState,
): Promise<SceneNode | null> {
  const { x, y, w, h } = rectPx(element.rect, page)

  switch (element.kind) {
    case 'text': {
      const node = createTextNode(page, element.text)
      const fontSize = Math.min(
        500,
        Math.max(8, Math.round(page.width * ROLE_SIZE[element.role])),
      )
      node.x = x
      node.y = y
      node.width = w
      node.height = Math.max(Math.round(fontSize * 1.3), h)
      node.fontSize = fontSize
      node.fontFamily = roleFontValue(element.font ?? (element.role === 'title' ? 'display' : 'sans'))
      node.fill = resolveColor(element.color, state.palette) ?? '#111827'
      node.stroke = resolveColor(element.stroke, state.palette) ?? node.fill
      node.strokeWidth = element.strokeWidth ?? 0
      node.fontWeight = element.weight ?? (element.role === 'title' || element.role === 'subtitle' ? 700 : 400)
      node.textAlign = element.align ?? (element.role === 'body' || element.role === 'caption' ? 'left' : 'center')
      node.fontStyle = element.italic ? 'italic' : 'normal'
      applyCommon(node, element)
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
      const fit = element.fit ?? 'cover'
      if (fit === 'contain') {
        const scale = Math.min(w / natural.width, h / natural.height)
        const fitW = Math.max(1, Math.round(natural.width * scale))
        const fitH = Math.max(1, Math.round(natural.height * scale))
        node.x = Math.round(x + (w - fitW) / 2)
        node.y = Math.round(y + (h - fitH) / 2)
        node.width = fitW
        node.height = fitH
      } else {
        node.x = x
        node.y = y
        node.width = w
        node.height = h
        node.crop = coverCropFor(w, h, natural.width, natural.height)
      }
      if (element.frame && element.frame !== 'rect') node.frameShape = element.frame
      if (element.radius !== undefined) node.radius = element.radius
      applyCommon(node, element)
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
      applyCommon(node, element)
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
      applyCommon(node, element)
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
      applyCommon(node, element)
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
      applyCommon(node, element)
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
        const bgNode = createImageNode(page, resolved.src, width, height)
        bgNode.x = 0
        bgNode.y = 0
        bgNode.width = width
        bgNode.height = height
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
