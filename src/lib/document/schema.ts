import { z } from 'zod'

/**
 * Modelo de documento propio (ver docs/decisions/0001-modelo-de-documento.md).
 * Es la única fuente de verdad del diseño. Fabric solo dibuja esto.
 *
 * Coordenadas: píxeles de la página, origen en la esquina superior izquierda,
 * rotación en grados alrededor del centro.
 */

const idSchema = z.string().min(1).max(64)

const colorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'Color hexadecimal inválido')

export const nodeAnimationSchema = z
  .object({
    preset: z.enum([
      'fade', 'rise', 'drop', 'slide', 'pop', 'zoom',
      'bounce', 'spin', 'elastic', 'jelly', 'flip3d', 'typewriter', 'path',
      'pulse', 'float', 'sway', 'shake', 'tremble', 'glow',
      'fadeOut', 'slideOut', 'zoomOut',
    ]),
    /** Segundos que espera antes de arrancar. */
    delay: z.number().min(0).max(10),
    /** Duración de la entrada en segundos. */
    duration: z.number().min(0.1).max(10),
    /** Fuerza de la animación (1 = normal). */
    intensity: z.number().min(0.2).max(3).optional(),
    /** Cuántas veces se repite la entrada. */
    repeat: z.number().int().min(1).max(5).optional(),
    /** Dirección de salida/entrada lateral. */
    direction: z.enum(['left', 'right', 'up', 'down']).optional(),
    /** Trayectoria personalizada (fracciones del tamaño, -2..2). */
    path: z
      .array(z.object({ x: z.number().min(-2).max(2), y: z.number().min(-2).max(2) }))
      .max(12)
      .optional(),
  })
  .nullable()
  .optional()

export const nodeKeyframeSchema = z.object({
  time: z.number().min(0).max(3600),
  x: z.number(), y: z.number(),
  width: z.number().positive().max(20_000),
  height: z.number().positive().max(20_000),
  rotation: z.number().min(-3600).max(3600),
  opacity: z.number().min(0).max(1),
})

const baseShape = {
  id: idSchema,
  x: z.number(),
  y: z.number(),
  width: z.number().positive().max(20_000),
  height: z.number().positive().max(20_000),
  rotation: z.number().min(-3600).max(3600),
  opacity: z.number().min(0).max(1),
  locked: z.boolean(),
  visible: z.boolean(),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
  /** Modo de fusión con lo que está debajo. */
  blendMode: z
    .enum([
      'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
      'color-dodge', 'color-burn', 'hard-light', 'soft-light',
      'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity',
    ])
    .optional(),
  /** Animación opcional. Sin animación o en null, el elemento queda quieto. */
  animation: nodeAnimationSchema,
  keyframes: z.array(nodeKeyframeSchema).max(100).optional(),
}

export const textShadowSchema = z.object({
  color: colorSchema,
  blur: z.number().min(0).max(200),
  offsetX: z.number().min(-200).max(200),
  offsetY: z.number().min(-200).max(200),
})

/** Degradado de relleno para texto y formas (varias paradas). */
export const gradientFillSchema = z.object({
  stops: z
    .array(z.object({ offset: z.number().min(0).max(1), color: colorSchema }))
    .min(2)
    .max(8),
  /** Ángulo en grados, igual que CSS: 90 = de izquierda a derecha. */
  angle: z.number().min(0).max(360),
})

/** Contornos adicionales detrás del principal (texto y formas). */
const strokesSchema = z
  .array(z.object({ color: colorSchema, width: z.number().min(1).max(200) }))
  .max(6)
  .optional()

const textStyle = {
  text: z.string().max(5000),
  fontSize: z.number().min(4).max(500),
  fontFamily: z.string().min(1).max(120),
  fontStyle: z.enum(['normal', 'italic']),
  fontWeight: z.union([z.literal(400), z.literal(700)]),
  textAlign: z.enum(['left', 'center', 'right', 'justify']),
  lineHeight: z.number().min(0.5).max(4),
  /** Espaciado entre letras en píxeles de la página. */
  letterSpacing: z.number().min(-200).max(400).optional(),
  underline: z.boolean().optional(),
  linethrough: z.boolean().optional(),
  overline: z.boolean().optional(),
  textDecorationColor: colorSchema.nullable().optional(),
  /** Texto sobre un arco: radio en píxeles de la página. null = recto. */
  textCurve: z.object({ radius: z.number().min(40).max(2000) }).nullable().optional(),
  /** Texto vertical: letras apiladas de arriba hacia abajo. */
  textVertical: z.boolean().optional(),
  /** Color detrás de las letras (resaltado). null = sin fondo. */
  textBackground: colorSchema.nullable().optional(),
  /** Degradado de relleno. Si está, reemplaza al color sólido. */
  fillGradient: gradientFillSchema.optional(),
  /** Imagen que rellena las letras (tiene prioridad sobre color/degradado). */
  fillImageSrc: z.string().max(8_000_000).optional(),
  fill: colorSchema,
  /** Contorno del texto. Opcional para abrir documentos viejos sin migración. */
  stroke: colorSchema.optional(),
  strokeWidth: z.number().min(0).max(50).optional(),
  /** Contornos adicionales detrás del principal. */
  strokes: strokesSchema,
  shadow: textShadowSchema.nullable().optional(),
  /** Sombras adicionales detrás de la principal. */
  shadows: z.array(textShadowSchema).max(3).optional(),
}

export const imageFiltersSchema = z.object({
  brightness: z.number().min(-1).max(1).optional(),
  contrast: z.number().min(-1).max(1).optional(),
  saturation: z.number().min(-1).max(1).optional(),
  blur: z.number().min(0).max(1).optional(),
  grayscale: z.boolean().optional(),
  sepia: z.boolean().optional(),
  /** Temperatura: -1 frío (azulado) a 1 cálido (anaranjado). */
  temperature: z.number().min(-1).max(1).optional(),
  /** Nitidez: -1 suave a 1 bien definido. */
  sharpness: z.number().min(-1).max(1).optional(),
})

/** Recorte como fracción de la imagen original (0 a 1 por lado). */
export const imageCropSchema = z
  .object({
    left: z.number().min(0).max(0.9),
    top: z.number().min(0).max(0.9),
    right: z.number().min(0).max(0.9),
    bottom: z.number().min(0).max(0.9),
  })
  .refine((value) => value.left + value.right < 1 && value.top + value.bottom < 1, {
    message: 'El recorte deja la imagen sin contenido visible',
  })

const shapeStyle = {
  fill: colorSchema,
  /** Sombras adicionales detrás de la principal. */
  shadows: z.array(textShadowSchema).max(3).optional(),
  /** Contornos adicionales detrás del principal. */
  strokes: strokesSchema,
  /** Degradado de relleno. Si está, reemplaza al color sólido. */
  fillGradient: gradientFillSchema.optional(),
  stroke: colorSchema,
  strokeWidth: z.number().min(0).max(100),
  radius: z.number().min(0).max(2000),
  shadow: textShadowSchema.nullable().optional(),
}

export const textNodeSchema = z.object({
  ...baseShape,
  type: z.literal('text'),
  ...textStyle,
  /** Intervalo opcional de aparición como subtítulo durante la exportación de video. */
  videoCaption: z.object({ start: z.number().min(0).max(3600), end: z.number().min(0).max(3600) }).refine((value) => value.end > value.start).optional(),
})

export const rectNodeSchema = z.object({
  ...baseShape,
  type: z.literal('rect'),
  ...shapeStyle,
})

export const ellipseNodeSchema = z.object({
  ...baseShape,
  type: z.literal('ellipse'),
  ...shapeStyle,
})

export const starNodeSchema = z.object({
  ...baseShape,
  type: z.literal('star'),
  ...shapeStyle,
})

export const triangleNodeSchema = z.object({
  ...baseShape,
  type: z.literal('triangle'),
  ...shapeStyle,
})

export const heartNodeSchema = z.object({
  ...baseShape,
  type: z.literal('heart'),
  ...shapeStyle,
})

export const diamondNodeSchema = z.object({
  ...baseShape,
  type: z.literal('diamond'),
  ...shapeStyle,
})

export const svgNodeSchema = z.object({
  ...baseShape,
  type: z.literal('svg'),
  /** Texto del SVG (no data URL): permite recolorear sus rellenos. */
  src: z.string().min(1).max(2_000_000),
  naturalWidth: z.number().positive().max(20_000),
  naturalHeight: z.number().positive().max(20_000),
  /** Color aplicado a los rellenos/trazo del SVG. Sin color: el original. */
  color: colorSchema.optional(),
  /** Color por parte: clave = orden de aparición del relleno/trazo en el texto SVG. */
  partColors: z.record(z.string(), colorSchema).optional(),
  shadow: textShadowSchema.nullable().optional(),
})

export const groupNodeSchema = z.object({
  ...baseShape,
  type: z.literal('group'),
  children: z.array(z.lazy(() => nodeSchema)).max(200),
})

export const pathNodeSchema = z.object({
  ...baseShape,
  type: z.literal('path'),
  /** Puntos del trazo relativos a la esquina del nodo, en píxeles de página. */
  points: z.array(z.object({ x: z.number(), y: z.number() })).min(2).max(5000),
  stroke: colorSchema,
  strokeWidth: z.number().min(0.5).max(500),
  fill: colorSchema.optional(),
  shadow: textShadowSchema.nullable().optional(),
})

export const tableNodeSchema = z.object({
  ...baseShape,
  type: z.literal('table'),
  rows: z.number().int().min(1).max(12),
  cols: z.number().int().min(1).max(8),
  /** Textos de las celdas en orden fila por fila. */
  cells: z.array(z.string().max(200)).max(96),
  headerFill: colorSchema.optional(),
  cellFill: colorSchema.optional(),
  textColor: colorSchema.optional(),
  fontSize: z.number().min(8).max(200).optional(),
  shadow: textShadowSchema.nullable().optional(),
})

export const chartNodeSchema = z.object({
  ...baseShape,
  type: z.literal('chart'),
  labels: z.array(z.string().max(40)).max(8),
  values: z.array(z.number().min(0).max(1_000_000)).max(8),
  barColor: colorSchema.optional(),
  textColor: colorSchema.optional(),
  fontSize: z.number().min(8).max(200).optional(),
  shadow: textShadowSchema.nullable().optional(),
})

export const imageNodeSchema = z.object({
  ...baseShape,
  type: z.literal('image'),
  /** URL remota o data URL. En la Etapa 2 pasa a ser una referencia a R2. */
  src: z.string().min(1).max(8_000_000),
  /** Si es video, src contiene su fotograma de portada y el archivo vive en IndexedDB. */
  mediaType: z.enum(['image', 'video']).optional(),
  videoAssetId: idSchema.optional(),
  videoDuration: z.number().positive().max(3600).optional(),
  videoTrimStart: z.number().min(0).max(3600).optional(),
  videoTrimEnd: z.number().min(0).max(3600).optional(),
  videoPlaybackRate: z.number().min(0.25).max(4).optional(),
  videoReverse: z.boolean().optional(),
  videoMuted: z.boolean().optional(),
  videoVolume: z.number().min(0).max(1).optional(),
  /** Relación de aspecto original, para no deformar al restaurar. */
  naturalWidth: z.number().positive().max(20_000),
  naturalHeight: z.number().positive().max(20_000),
  /** Ajustes de imagen opcionales, aplicados con filtros de Fabric. */
  filters: imageFiltersSchema.optional(),
  /** Recorte opcional, como fracción de la imagen original. */
  crop: imageCropSchema.optional(),
  flipX: z.boolean().optional(),
  flipY: z.boolean().optional(),
  /** Esquinas redondeadas / recorte circular de la imagen. */
  radius: z.number().min(0).max(2000).optional(),
  /** Forma del marco que recorta la foto (tiene prioridad sobre el radio). */
  frameShape: z.enum(['rect', 'circle', 'star', 'triangle', 'heart']).optional(),
  /** Trazado SVG libre que recorta la foto (marcos con hueco a medida). */
  clipPathData: z.string().max(20_000).optional(),
  shadow: textShadowSchema.nullable().optional(),
})

export const nodeSchema: z.ZodType<SceneNode> = z.discriminatedUnion('type', [
  textNodeSchema,
  rectNodeSchema,
  ellipseNodeSchema,
  starNodeSchema,
  triangleNodeSchema,
  heartNodeSchema,
  diamondNodeSchema,
  groupNodeSchema,
  svgNodeSchema,
  pathNodeSchema,
  tableNodeSchema,
  chartNodeSchema,
  imageNodeSchema,
])

export const pageGradientSchema = z.object({
  from: colorSchema,
  to: colorSchema,
  /** Ángulo en grados, igual que CSS: 90 = de izquierda a derecha. */
  angle: z.number().min(0).max(360),
})

export const pageSchema = z.object({
  id: idSchema,
  width: z.number().positive().max(20_000),
  height: z.number().positive().max(20_000),
  background: colorSchema,
  /** Degradado opcional sobre el color de fondo. */
  gradient: pageGradientSchema.optional(),
  nodes: z.array(nodeSchema).max(500),
})

export const documentSchema = z.object({
  version: z.literal(1),
  id: idSchema,
  name: z.string().min(1).max(120),
  pages: z.array(pageSchema).min(1).max(20),
})

export type TextNode = z.infer<typeof textNodeSchema>
export type RectNode = z.infer<typeof rectNodeSchema>
export type EllipseNode = z.infer<typeof ellipseNodeSchema>
export type StarNode = z.infer<typeof starNodeSchema>
export type TriangleNode = z.infer<typeof triangleNodeSchema>
export type HeartNode = z.infer<typeof heartNodeSchema>
export type DiamondNode = z.infer<typeof diamondNodeSchema>
export type GroupNode = {
  id: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  locked: boolean
  visible: boolean
  flipX?: boolean
  flipY?: boolean
  blendMode?: string
  animation?: NodeAnimation
  keyframes?: NodeKeyframe[] | null
  type: 'group'
  children: SceneNode[]
}
export type ImageNode = z.infer<typeof imageNodeSchema>
export type SvgNode = z.infer<typeof svgNodeSchema>
export type PathNode = z.infer<typeof pathNodeSchema>
export type TableNode = z.infer<typeof tableNodeSchema>
export type ChartNode = z.infer<typeof chartNodeSchema>
export type SceneNode =
  | TextNode
  | RectNode
  | EllipseNode
  | StarNode
  | TriangleNode
  | HeartNode
  | DiamondNode
  | GroupNode
  | SvgNode
  | PathNode
  | TableNode
  | ChartNode
  | ImageNode
export type Page = Omit<z.infer<typeof pageSchema>, 'nodes'> & { nodes: SceneNode[] }
export type DesignDocument = Omit<z.infer<typeof documentSchema>, 'pages'> & { pages: Page[] }
export type TextShadow = z.infer<typeof textShadowSchema>
export type NodeAnimation = z.infer<typeof nodeAnimationSchema>
export type ImageFilters = z.infer<typeof imageFiltersSchema>
export type ImageCrop = z.infer<typeof imageCropSchema>
export type PageGradient = z.infer<typeof pageGradientSchema>
export type GradientFill = z.infer<typeof gradientFillSchema>

export type NodeKind = SceneNode['type']

/** Campos editables de cualquier nodo. El patch se valida al aplicarlo. */
export type NodeKeyframe = z.infer<typeof nodeKeyframeSchema>

export type NodePatch = {
  x?: number
  y?: number
  width?: number
  height?: number
  rotation?: number
  opacity?: number
  locked?: boolean
  visible?: boolean
  text?: string
  videoCaption?: { start: number; end: number } | null
  keyframes?: NodeKeyframe[]
  fontSize?: number
  fontFamily?: string
  fontStyle?: 'normal' | 'italic'
  fontWeight?: 400 | 700
  textAlign?: 'left' | 'center' | 'right' | 'justify'
  lineHeight?: number
  letterSpacing?: number
  underline?: boolean
  linethrough?: boolean
  overline?: boolean
  textDecorationColor?: string | null
  textCurve?: { radius: number } | null
  textVertical?: boolean
  fillImageSrc?: string
  textBackground?: string | null
  fillGradient?: GradientFill | null
  fill?: string
  stroke?: string
  strokeWidth?: number
  radius?: number
  frameShape?: 'rect' | 'circle' | 'star' | 'triangle' | 'heart'
  clipPathData?: string
  partColors?: Record<string, string>
  blendMode?: string
  strokes?: Array<{ color: string; width: number }>
  points?: Array<{ x: number; y: number }>
  rows?: number
  cols?: number
  cells?: string[]
  headerFill?: string
  cellFill?: string
  textColor?: string
  labels?: string[]
  values?: number[]
  barColor?: string
  color?: string
  src?: string
  mediaType?: 'image' | 'video'
  videoAssetId?: string
  videoDuration?: number
  videoTrimStart?: number
  videoTrimEnd?: number
  videoPlaybackRate?: number
  videoReverse?: boolean
  videoMuted?: boolean
  videoVolume?: number
  naturalWidth?: number
  naturalHeight?: number
  shadow?: z.infer<typeof textShadowSchema> | null
  shadows?: Array<z.infer<typeof textShadowSchema>>
  filters?: z.infer<typeof imageFiltersSchema>
  crop?: z.infer<typeof imageCropSchema>
  flipX?: boolean
  flipY?: boolean
  /** null quita la animación. */
  animation?: NodeAnimation
}

/** Solo estos campos existen por tipo de nodo. Evita escribir estilos ajenos. */
const PATCH_KEYS: Record<NodeKind, ReadonlyArray<keyof NodePatch>> = {
  text: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'keyframes', 'flipX', 'flipY', 'blendMode',
    'text', 'videoCaption', 'fontSize', 'fontFamily', 'fontStyle', 'fontWeight', 'textAlign',
    'lineHeight', 'letterSpacing', 'underline', 'linethrough', 'overline', 'textDecorationColor', 'textBackground', 'textCurve', 'textVertical', 'fillImageSrc', 'fillGradient', 'fill', 'stroke', 'strokeWidth', 'strokes', 'shadow', 'shadows', 'shadows',
  ],
  rect: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'fillGradient', 'fill', 'stroke', 'strokeWidth', 'strokes', 'radius', 'shadow', 'shadows',
  ],
  ellipse: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'fillGradient', 'fill', 'stroke', 'strokeWidth', 'strokes', 'shadow', 'shadows',
  ],
  star: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'fillGradient', 'fill', 'stroke', 'strokeWidth', 'strokes', 'radius', 'shadow', 'shadows',
  ],
  triangle: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'fillGradient', 'fill', 'stroke', 'strokeWidth', 'strokes', 'radius', 'shadow', 'shadows',
  ],
  heart: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'fillGradient', 'fill', 'stroke', 'strokeWidth', 'strokes', 'radius', 'shadow', 'shadows',
  ],
  diamond: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'fillGradient', 'fill', 'stroke', 'strokeWidth', 'strokes', 'radius', 'shadow', 'shadows',
  ],
  group: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
  ],
  svg: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'src', 'naturalWidth', 'naturalHeight', 'color', 'partColors', 'shadow',
  ],
  path: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'points', 'stroke', 'strokeWidth', 'fill', 'shadow',
  ],
  table: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'rows', 'cols', 'cells', 'headerFill', 'cellFill', 'textColor', 'fontSize', 'shadow',
  ],
  chart: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'labels', 'values', 'barColor', 'textColor', 'fontSize', 'shadow',
  ],
  image: [
    'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation', 'flipX', 'flipY', 'blendMode',
    'filters', 'crop', 'flipX', 'flipY', 'radius', 'frameShape', 'clipPathData', 'shadow', 'src', 'mediaType', 'videoAssetId', 'videoDuration', 'videoTrimStart', 'videoTrimEnd', 'videoPlaybackRate', 'videoReverse', 'videoMuted', 'videoVolume', 'naturalWidth', 'naturalHeight',
  ],
}

export function allowedPatchKeys(kind: NodeKind): ReadonlyArray<keyof NodePatch> {
  return PATCH_KEYS[kind]
}

export function sanitizePatch(node: SceneNode, patch: NodePatch): NodePatch {
  const result: Record<string, unknown> = {}
  for (const key of allowedPatchKeys(node.type)) {
    const value = patch[key]
    if (value !== undefined) result[key] = value
  }
  return result as NodePatch
}

/** Campos que no son "estilo": posición, tamaño, orden, animación, etc. */
const NON_STYLE_KEYS = new Set<keyof NodePatch>([
  'x', 'y', 'width', 'height', 'rotation', 'opacity', 'locked', 'visible', 'animation',
  'text', 'src',
])

/** Extrae solo la apariencia de un nodo, para copiarla a otro elemento. */
export function stylePatchOf(node: SceneNode): NodePatch {
  const result: Record<string, unknown> = {}
  for (const key of allowedPatchKeys(node.type)) {
    if (NON_STYLE_KEYS.has(key)) continue
    const value = (node as unknown as Record<string, unknown>)[key]
    if (value !== undefined) result[key] = value
  }
  return result as NodePatch
}

/** Valida un documento venido de disco o de red. Lanza si es inválido. */
export function parseDocument(raw: unknown): DesignDocument {
  return documentSchema.parse(migrate(raw)) as unknown as DesignDocument
}

export function safeParseDocument(raw: unknown):
  | { ok: true; document: DesignDocument }
  | { ok: false; error: string } {
  try {
    return { ok: true, document: parseDocument(raw) }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Documento inválido' }
  }
}

/**
 * Migraciones de versión. Hoy solo existe la v1; cuando cambie el formato,
 * acá se transforma el documento viejo al nuevo antes de validarlo.
 *
 * También completa lo que falta en archivos simplificados (sin ids de
 * documento/página, textos con `align`, fotos sin tamaño natural, formas sin
 * borde): esas plantillas se escriben a mano o desde otra herramienta.
 */
function randomIdPart(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '').slice(0, 8)
    }
  } catch {
    // Sin crypto utilizable se cae al azar de abajo.
  }
  return Math.random().toString(36).slice(2, 10)
}

function normalizeNode(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw
  const node = { ...(raw as Record<string, unknown>) }
  const type = typeof node.type === 'string' ? node.type : 'rect'

  if (typeof node.id !== 'string' || !node.id) node.id = `${type.slice(0, 1)}_${randomIdPart()}`
  if (node.x === undefined) node.x = 0
  if (node.y === undefined) node.y = 0
  if (node.width === undefined) node.width = 100
  if (node.height === undefined) node.height = 100
  if (node.rotation === undefined) node.rotation = 0
  if (node.opacity === undefined) node.opacity = 1
  if (node.locked === undefined) node.locked = false
  if (node.visible === undefined) node.visible = true

  if (type === 'text') {
    if (node.textAlign === undefined) {
      const align = node.align
      node.textAlign =
        align === 'center' || align === 'right' || align === 'justify' || align === 'left'
          ? align
          : 'left'
    }
    delete node.align
    if (node.fontStyle !== 'italic') node.fontStyle = 'normal'
    if (node.fontWeight !== 400 && node.fontWeight !== 700) node.fontWeight = 700
    if (node.lineHeight === undefined) node.lineHeight = 1.2
    if (node.fontSize === undefined) node.fontSize = 48
    if (node.fontFamily === undefined) node.fontFamily = 'Arial, Helvetica, sans-serif'
    if (node.fill === undefined) node.fill = '#111827'
    if (node.text === undefined) node.text = ''
  } else if (type === 'image') {
    if (node.naturalWidth === undefined) {
      node.naturalWidth = typeof node.width === 'number' ? node.width : 100
    }
    if (node.naturalHeight === undefined) {
      node.naturalHeight = typeof node.height === 'number' ? node.height : 100
    }
  } else if (type === 'rect' || type === 'ellipse' || type === 'star' || type === 'triangle' || type === 'heart') {
    if (node.fill === undefined) node.fill = '#111827'
    if (node.stroke === undefined) node.stroke = typeof node.fill === 'string' ? node.fill : '#111827'
    if (node.strokeWidth === undefined) node.strokeWidth = 0
    if (node.radius === undefined) node.radius = 0
  }

  return node
}

function migrate(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw
  const doc = { ...(raw as Record<string, unknown>) }

  if (doc.version === undefined) doc.version = 1
  if (typeof doc.id !== 'string' || !doc.id) doc.id = `d_${randomIdPart()}`
  if (typeof doc.name !== 'string' || !doc.name) doc.name = 'Diseño sin nombre'

  if (Array.isArray(doc.pages)) {
    doc.pages = doc.pages.map((rawPage) => {
      if (typeof rawPage !== 'object' || rawPage === null) return rawPage
      const page = { ...(rawPage as Record<string, unknown>) }
      if (typeof page.id !== 'string' || !page.id) page.id = `p_${randomIdPart()}`
      if (page.background === undefined) page.background = '#ffffff'
      if (Array.isArray(page.nodes)) page.nodes = page.nodes.map(normalizeNode)
      return page
    })
  }

  return doc
}
