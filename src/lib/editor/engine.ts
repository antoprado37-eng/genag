import {
  ActiveSelection,
  Canvas,
  Ellipse,
  FabricImage,
  Gradient,
  Group,
  Path,
  Pattern,
  PencilBrush,
  Polygon,
  Polyline,
  Rect,
  Shadow,
  Text as FabricText,
  Textbox,
  filters,
  util,
  type FabricObject,
} from 'fabric'
import { createId } from '../document/factory'
import type {
  DesignDocument,
  GroupNode,
  ImageNode,
  NodePatch,
  Page,
  PathNode,
  ChartNode,
  PageGradient,
  GradientFill,
  SceneNode,
  SvgNode,
  TableNode,
  TextShadow,
} from '../document/schema'
import type { Command } from './commands'
import { keyframeAt, motionAt, motionEndTime, REST_MOTION, type MotionState } from './motion'
import { defaultVideoQuality, pickVideoMimeType, VIDEO_MAX_SIDE, type VideoQuality } from '../export/video'
import { loadVideoAsset } from '../storage/local'
import { eraseImageStroke } from './image-eraser'

export type Guide = {
  orientation: 'vertical' | 'horizontal'
  /** Posición en píxeles de pantalla, relativa al lienzo. */
  position: number
}

export type RecordedVideo = {
  blob: Blob
  extension: 'mp4' | 'webm'
}

type EngineHandlers = {
  onChange: (command: Command) => void
  onSelection: (ids: string[]) => void
  onView?: (zoom: number) => void
  onGuides?: (guides: Guide[]) => void
}

/** El lienzo siempre entra completo al 100 %; el zoom solo acerca. */
export const MIN_ZOOM = 1
export const MAX_ZOOM = 6

const round = (value: number): number => Math.round(value * 100) / 100

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Convierte un ángulo CSS (0 = abajo→arriba, 90 = izquierda→derecha) en los
 * puntos del degradado de Fabric, cubriendo toda la caja.
 */
function gradientCoords(
  angle: number,
  width: number,
  height: number,
): { x1: number; y1: number; x2: number; y2: number } {
  const radians = (angle * Math.PI) / 180
  const dx = Math.sin(radians)
  const dy = -Math.cos(radians)
  const length = Math.abs(width * dx) + Math.abs(height * dy)
  const cx = width / 2
  const cy = height / 2
  return {
    x1: cx - (dx * length) / 2,
    y1: cy - (dy * length) / 2,
    x2: cx + (dx * length) / 2,
    y2: cy + (dy * length) / 2,
  }
}

function closestSnap(
  edges: number[],
  targets: number[],
  threshold: number,
): { delta: number; target: number } | null {
  let best: { delta: number; target: number } | null = null
  for (const edge of edges) {
    for (const target of targets) {
      const delta = target - edge
      if (Math.abs(delta) > threshold) continue
      if (!best || Math.abs(delta) < Math.abs(best.delta)) best = { delta, target }
    }
  }
  return best
}

function makeGradient(
  gradient: PageGradient,
  width: number,
  height: number,
): Gradient<'linear'> {
  return new Gradient({
    type: 'linear',
    gradientUnits: 'pixels',
    coords: gradientCoords(gradient.angle, width, height),
    colorStops: [
      { offset: 0, color: gradient.from },
      { offset: 1, color: gradient.to },
    ],
  })
}

/** Relleno de un nodo: degradado si lo tiene, o su color sólido. */
function fillOf(node: { fill: string; fillGradient?: GradientFill }): string | Gradient<'linear'> {
  if (!node.fillGradient) return node.fill
  return new Gradient({
    type: 'linear',
    gradientUnits: 'percentage',
    coords: gradientCoords(node.fillGradient.angle, 100, 100),
    colorStops: node.fillGradient.stops,
  })
}

function makeShadow(shadow: TextShadow | null | undefined, scale: number): Shadow | null {
  if (!shadow) return null
  return new Shadow({
    color: shadow.color,
    blur: shadow.blur * scale,
    offsetX: shadow.offsetX * scale,
    offsetY: shadow.offsetY * scale,
  })
}

/**
 * Recorte redondeado para imágenes. Fabric dibuja el clipPath en coordenadas
 * locales de la imagen (antes de su escala), así que el radio se convierte.
 */
function makeRoundedClip(
  radius: number,
  displayWidth: number,
  naturalWidth: number,
  naturalHeight: number,
): Rect {
  const localRadius = (radius * naturalWidth) / Math.max(1, displayWidth)
  return new Rect({
    width: naturalWidth,
    height: naturalHeight,
    rx: localRadius,
    ry: localRadius,
    originX: 'center',
    originY: 'center',
    left: 0,
    top: 0,
  })
}

/** Puntos de una estrella de 5 puntas, centrados y tocando los bordes. */
function starPoints(width: number, height: number): Array<{ x: number; y: number }> {
  const raw: Array<{ x: number; y: number }> = []
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? 1 : 0.45
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    raw.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius })
  }
  const minX = Math.min(...raw.map((point) => point.x))
  const maxX = Math.max(...raw.map((point) => point.x))
  const minY = Math.min(...raw.map((point) => point.y))
  const maxY = Math.max(...raw.map((point) => point.y))
  return raw.map((point) => ({
    x: ((point.x - minX) / (maxX - minX) - 0.5) * width,
    y: ((point.y - minY) / (maxY - minY) - 0.5) * height,
  }))
}

/** Puntos de un triángulo con vértice arriba, centrados en el origen. */
function trianglePoints(width: number, height: number): Array<{ x: number; y: number }> {
  return [
    { x: 0, y: -height / 2 },
    { x: width / 2, y: height / 2 },
    { x: -width / 2, y: height / 2 },
  ]
}

/** Trazado de corazón en una caja de 100×100, centrado en el origen. */
const HEART_PATH =
  'M 0 40 C -30 15 -45 -5 -45 -22 C -45 -36 -34 -44 -23 -44 C -12 -44 -3 -37 0 -28 ' +
  'C 3 -37 12 -44 23 -44 C 34 -44 45 -36 45 -22 C 45 -5 30 15 0 40 Z'

/** Recorte de la foto con forma de marco (estrella, corazón, triángulo, círculo). */
function makeFrameClip(
  shape: 'rect' | 'circle' | 'star' | 'triangle' | 'heart' | undefined,
  width: number,
  height: number,
): FabricObject | undefined {
  const center = { originX: 'center', originY: 'center', left: 0, top: 0 } as const
  switch (shape) {
    case 'circle':
      return new Ellipse({ rx: width / 2, ry: height / 2, ...center })
    case 'star':
      return new Polygon(starPoints(width, height), center)
    case 'triangle':
      return new Polygon(trianglePoints(width, height), center)
    case 'heart':
      return new Path(HEART_PATH, { ...center, scaleX: width / 100, scaleY: height / 100 })
    default:
      return undefined
  }
}

/**
 * Recorte con trazado libre (ruta SVG de un slot de marco). El trazado se
 * escala para que sus límites coincidan con la caja visible de la foto,
 * en coordenadas locales como el resto de los recortes.
 */
function makePathClip(
  pathData: string,
  visibleWidth: number,
  visibleHeight: number,
): FabricObject | undefined {
  try {
    const path = new Path(pathData, {
      originX: 'center',
      originY: 'center',
      left: 0,
      top: 0,
    })
    const boundsWidth = path.width || 1
    const boundsHeight = path.height || 1
    path.set({
      scaleX: visibleWidth / boundsWidth,
      scaleY: visibleHeight / boundsHeight,
    })
    return path
  } catch {
    return undefined
  }
}

/** Puntos de un rombo centrado en el origen. */
function diamondPoints(width: number, height: number): Array<{ x: number; y: number }> {
  return [
    { x: 0, y: -height / 2 },
    { x: width / 2, y: 0 },
    { x: 0, y: height / 2 },
    { x: -width / 2, y: 0 },
  ]
}

/** Recolorea los rellenos/trazo de un SVG (salvo los `none`). */
function recolorSvg(
  text: string,
  color?: string,
  partColors?: Record<string, string>,
): string {
  if (!color && !partColors) return text
  let counter = 0
  const result = text.replace(
    /\b(fill|stroke)="[^"]*"/gi,
    (match, _attr: string, offset: number, whole: string) => {
      const index = counter++
      const target = partColors?.[String(index)] ?? color
      if (!target) return match
      if (/none/i.test(whole.slice(offset, offset + 40))) return match
      return match.replace(/"[^"]*"/, `"${target}"`)
    },
  )
  return color ? result.replace(/fill\s*:\s*[^;"}]+/gi, `fill:${color}`) : result
}

/** URL de datos del SVG ya recoloreado, lista para cargar como imagen. */
function svgDataUrl(nodeSvg: SvgNode): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(recolorSvg(nodeSvg.src, nodeSvg.color, nodeSvg.partColors))}`
}

/**
 * Adaptador de dibujo. Traduce el documento (fuente de verdad) a objetos de
 * Fabric y los gestos del usuario de vuelta a comandos. Fabric nunca se guarda.
 *
 * Las coordenadas del documento están en píxeles de página. El lienzo se dibuja
 * a una escala menor para entrar en pantalla; `scale` convierte entre ambos.
 */
export class CanvasEngine {
  private readonly canvas: Canvas
  private readonly handlers: EngineHandlers
  private readonly objects = new Map<string, FabricObject>()
  private readonly ids = new WeakMap<FabricObject, string>()
  private readonly loadingImages = new Set<string>()
  private readonly filterSignatures = new Map<string, string>()
  private readonly imageSources = new Map<string, string>()
  private readonly elementCache = new Map<string, HTMLImageElement>()
  private readonly effectWrappers = new WeakSet<FabricObject>()

  private page: Page | null = null
  private scale = 1
  private applying = false
  private disposed = false

  // Vista (zoom y paneo) independiente del documento. `zoom` es relativo al
  // lienzo ajustado a la pantalla: 1 = entra completo, 2 = al doble.
  private zoom = 1
  private viewX = 0
  private viewY = 0
  private viewWidth = 0
  private viewHeight = 0

  // Selección múltiple que hay que reconstruir después de reordenar el lienzo.
  private pendingSelection: string[] | null = null

  // Reproducción de animaciones: segundo que se está mostrando (null = quieto).
  private doc: DesignDocument | null = null
  private motionTime: number | null = null
  private motionFrame = 0
  private suspended: string[] | null = null
  private recording = false
  private animatedTimer: number | undefined
  private eraserMode = false
  private drawColor = '#111827'
  private drawWidth = 8
  private isStroking = false
  private drawingPoints: Array<{ x: number; y: number }> = []
  private readonly fillImageCache = new Map<string, HTMLImageElement>()
  private readonly fillImageLoading = new Set<string>()

  // Reencuadre con doble clic: foto que se está moviendo dentro de su marco.
  private cropPan: {
    nodeId: string
    start: { x: number; y: number }
    orig: { left: number; top: number; right: number; bottom: number }
    current: { left: number; top: number; right: number; bottom: number }
  } | null = null

  constructor(element: HTMLCanvasElement, handlers: EngineHandlers) {
    this.handlers = handlers
    this.canvas = new Canvas(element, {
      preserveObjectStacking: true,
      backgroundColor: '#ffffff',
      selection: true,
    })
    this.canvas.selectionColor = 'rgba(168, 85, 247, 0.10)'
    this.canvas.selectionBorderColor = '#a855f7'
    this.canvas.selectionLineWidth = 1
    this.canvas.upperCanvasEl.addEventListener('wheel', this.handleWheel, { passive: false })

    this.canvas.on('object:modified', ({ target }) => {
      this.emitGuides([])
      this.handleModified(target)
    })
    this.canvas.on('path:created', ({ path }) => this.handlePathCreated(path as unknown as Path))
    this.canvas.on('mouse:down', ({ e }) => {
      if (!this.canvas.isDrawingMode && !this.eraserMode) return
      this.isStroking = true
      this.drawingPoints = [this.pagePointFromEvent(e)]
    })
    this.canvas.on('mouse:move', ({ e }) => {
      if (!this.isStroking || (!this.canvas.isDrawingMode && !this.eraserMode)) return
      const point = this.pagePointFromEvent(e)
      const last = this.drawingPoints[this.drawingPoints.length - 1]
      if (!last || Math.hypot(point.x - last.x, point.y - last.y) > 2) {
        this.drawingPoints.push(point)
      }
    })
    this.canvas.on('mouse:up', ({ e }) => {
      if (this.isStroking && (this.canvas.isDrawingMode || this.eraserMode)) {
        this.drawingPoints.push(this.pagePointFromEvent(e))
        if (this.eraserMode) void this.finishEraseStroke()
      }
      this.isStroking = false
    })
    this.canvas.on('text:editing:exited', ({ target }) => this.handleModified(target))
    this.canvas.on('object:moving', ({ target }) => this.snapMoving(target))
    this.canvas.on('mouse:dblclick', ({ e, target }) => {
      if (!target || this.motionTime !== null) return
      const id = this.ids.get(target)
      if (!id) return
      const node = this.page?.nodes.find((candidate) => candidate.id === id)
      if (!node || node.type !== 'image' || node.locked) return
      this.beginCropPan(id, this.pagePointFromEvent(e))
    })
    this.canvas.on('mouse:move', ({ e }) => {
      if (this.cropPan) this.moveCropPan(this.pagePointFromEvent(e))
    })
    this.canvas.on('mouse:up', () => {
      this.emitGuides([])
      if (this.cropPan) this.endCropPan()
    })
    this.canvas.on('selection:created', () => this.emitSelection())
    this.canvas.on('selection:updated', () => this.emitSelection())
    this.canvas.on('selection:cleared', () => {
      if (!this.applying) this.handlers.onSelection([])
    })
  }

  get currentScale(): number {
    return this.scale
  }

  get pageSize(): { width: number; height: number } {
    return { width: this.page?.width ?? 0, height: this.page?.height ?? 0 }
  }

  get maxZoom(): number {
    return MAX_ZOOM
  }

  /** Espera a que terminen de cargar las fotos del lienzo. */
  async waitForImages(): Promise<void> {
    await this.whenImagesReady()
  }

  getViewport(): { zoom: number; x: number; y: number; width: number; height: number } {
    return {
      zoom: this.zoom,
      x: this.viewX,
      y: this.viewY,
      width: this.viewWidth,
      height: this.viewHeight,
    }
  }

  /** Acerca o aleja manteniendo quieto el punto indicado (en píxeles del lienzo). */
  setZoomAt(point: { x: number; y: number }, zoom: number): void {
    if (this.disposed) return
    const next = clamp(zoom, MIN_ZOOM, MAX_ZOOM)
    const sceneX = (point.x - this.viewX) / this.zoom
    const sceneY = (point.y - this.viewY) / this.zoom
    this.zoom = next
    this.viewX = point.x - sceneX * next
    this.viewY = point.y - sceneY * next
    this.commitView()
  }

  zoomBy(factor: number): void {
    this.setZoomAt(
      { x: this.viewWidth / 2, y: this.viewHeight / 2 },
      this.zoom * factor,
    )
  }

  /** Vuelve a mostrar el lienzo completo. */
  resetView(): void {
    if (this.disposed) return
    this.zoom = 1
    this.viewX = 0
    this.viewY = 0
    this.commitView()
  }

  /**
   * Centra la vista en el nodo indicado (sin cambiar el zoom).
   * Si el zoom es 1, la página entera ya se ve y el paneo queda en 0.
   */
  focusNode(nodeId: string): void {
    if (this.disposed || !this.page) return
    const node = this.page.nodes.find((candidate) => candidate.id === nodeId)
    if (!node) return
    const centerX = node.x + node.width / 2
    const centerY = node.y + node.height / 2
    this.viewX = this.viewWidth / 2 - centerX * this.scale * this.zoom
    this.viewY = this.viewHeight / 2 - centerY * this.scale * this.zoom
    this.commitView()
  }

  /** Vista calculada por los gestos táctiles (pellizco y arrastre con dos dedos). */
  applyView(zoom: number, x: number, y: number): void {
    if (this.disposed) return
    this.zoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM)
    this.viewX = x
    this.viewY = y
    this.commitView()
  }

  isEditingText(): boolean {
    const active = this.canvas.getActiveObject()
    return active instanceof Textbox && Boolean(active.isEditing) && !this.disposed
  }

  render(doc: DesignDocument, displayWidth: number, displayHeight: number): void {
    if (this.disposed) return
    this.doc = doc
    // Durante la grabación el lienzo tiene el tamaño del video; un cambio de
    // tamaño de ventana no lo puede agrandar o achicar en medio del video.
    if (this.recording) return
    this.internalRender(doc, displayWidth, displayHeight)
  }

  /** Dibujo real del documento. `render` decide si corresponde hacerlo ahora. */
  private internalRender(doc: DesignDocument, displayWidth: number, displayHeight: number): void {
    this.emitGuides([])
    const page = doc.pages[0]
    if (!page || displayWidth <= 0 || displayHeight <= 0) return

    this.page = page
    this.scale = displayWidth / page.width

    const previousWidth = this.viewWidth
    const previousHeight = this.viewHeight
    this.viewWidth = displayWidth
    this.viewHeight = displayHeight

    if (this.canvas.getWidth() !== displayWidth || this.canvas.getHeight() !== displayHeight) {
      this.canvas.setDimensions({ width: displayWidth, height: displayHeight })
    }
    this.canvas.backgroundColor = page.gradient
      ? makeGradient(page.gradient, displayWidth, displayHeight)
      : page.background

    // Si cambia el tamaño disponible (rotar el celular, abrir el panel), se
    // conserva el punto que el usuario estaba mirando y se recorta el paneo.
    if (previousWidth > 0 && previousHeight > 0 && this.zoom > 1) {
      const focusX = (previousWidth / 2 - this.viewX) / (this.zoom * previousWidth)
      const focusY = (previousHeight / 2 - this.viewY) / (this.zoom * previousHeight)
      this.viewX = displayWidth / 2 - focusX * this.zoom * displayWidth
      this.viewY = displayHeight / 2 - focusY * this.zoom * displayHeight
    }
    this.commitView()

    this.applying = true
    try {
      const alive = new Set(page.nodes.map((node) => node.id))

      for (const [id, object] of [...this.objects]) {
        if (!alive.has(id)) {
          this.objects.delete(id)
          this.canvas.remove(object)
        }
      }

      for (const node of page.nodes) this.upsert(node)

      page.nodes.forEach((node, index) => {
        const object = this.objects.get(node.id)
        if (!object) return
        if (this.canvas.getObjects().indexOf(object) !== index) {
          this.canvas.moveObjectTo(object, index)
        }
      })
    } finally {
      this.applying = false
    }

    this.canvas.requestRenderAll()
    this.updateAnimatedLoop()

    // Un arrastre con varios objetos deshace la selección temporalmente para
    // que cada nodo se vuelva a dibujar en su posición nueva. Acá se reconstruye
    // el recuadro de selección con los objetos ya actualizados.
    if (this.pendingSelection) {
      const pending = this.pendingSelection
      this.pendingSelection = null
      this.setSelection(pending)
    }
  }

  setSelection(ids: string[]): void {
    if (this.disposed) return
    // Con una animación en pantalla no se dibuja el recuadro de selección;
    // se recuerda la selección para restaurarla cuando termina.
    if (this.motionTime !== null) {
      this.suspended = ids
      return
    }

    const active = this.canvas
      .getActiveObjects()
      .map((object) => this.ids.get(object))
      .filter((id): id is string => Boolean(id))

    const same = active.length === ids.length && active.every((id) => ids.includes(id))
    if (same) return

    this.applying = true
    try {
      this.canvas.discardActiveObject()
      const objects = ids
        .map((id) => this.objects.get(id))
        .filter((object): object is FabricObject => Boolean(object && object.selectable !== false))

      if (objects.length === 1) {
        this.canvas.setActiveObject(objects[0]!)
      } else if (objects.length > 1) {
        this.canvas.setActiveObject(new ActiveSelection(objects, { canvas: this.canvas }))
      }
    } finally {
      this.applying = false
    }
    this.canvas.requestRenderAll()
  }

  exportDataUrl(
    format: 'png' | 'jpeg' | 'webp',
    outputScale: number,
    quality = 0.92,
    options: { transparent?: boolean } = {},
  ): string {
    const multiplier = outputScale / this.scale
    // La exportación siempre sale del documento completo, sin zoom ni paneo.
    const viewport = this.canvas.viewportTransform
    const background = this.canvas.backgroundColor
    const transparent = options.transparent === true && format === 'png'
    this.canvas.viewportTransform = [1, 0, 0, 1, 0, 0]
    if (transparent) this.canvas.backgroundColor = ''
    try {
      return this.canvas.toDataURL({ format, multiplier, quality })
    } finally {
      this.canvas.viewportTransform = viewport
      if (transparent) this.canvas.backgroundColor = background
    }
  }

  discardSelection(): void {
    this.canvas.discardActiveObject()
    this.canvas.requestRenderAll()
  }

  /**
   * Muestra las animaciones tal como están en el segundo `time`. Con `null`
   * los elementos vuelven a su lugar: es lo que se ve y lo que se exporta
   * como imagen.
   */
  setMotionTime(time: number | null): void {
    if (this.disposed || !this.page) return
    if (time === null) {
      this.motionTime = null
      this.applyMotionToAll()
      this.resumeSelection()
    } else {
      this.motionTime = time
      this.suspendSelection()
      this.applyMotionToAll()
    }
    this.canvas.requestRenderAll()
  }

  /**
   * Activa el pincel de dibujo libre o el borrador de trazos.
   * Con null apaga ambos y vuelve la selección normal.
   */
  setDrawing(mode: { color: string; width: number; eraser: boolean } | null): void {
    if (this.disposed) return
    this.eraserMode = mode?.eraser === true
    if (mode) this.drawWidth = mode.width
    if (!mode || mode.eraser) {
      this.canvas.isDrawingMode = false
      this.canvas.selection = !mode
      return
    }
    this.drawColor = mode.color
    this.drawWidth = mode.width
    const brush = new PencilBrush(this.canvas)
    brush.color = mode.color
    brush.width = Math.max(1, mode.width * this.scale)
    this.canvas.freeDrawingBrush = brush
    this.canvas.isDrawingMode = true
    this.canvas.selection = false
  }

  private async finishEraseStroke(): Promise<void> {
    const points = this.drawingPoints
    this.drawingPoints = []
    if (!this.page || points.length < 1 || this.motionTime !== null) return
    const active = this.canvas.getActiveObject()
    const selectedId = active ? this.ids.get(active) : undefined
    const selected = this.page.nodes.find((node) => node.id === selectedId)
    if (selected?.type === 'image' && selected.mediaType !== 'video' && !selected.locked) {
      try {
        const src = await eraseImageStroke(selected, points, Math.max(6, this.drawWidth))
        this.handlers.onChange({
          type: 'updateNode',
          pageId: this.page.id,
          nodeId: selected.id,
          patch: { src },
        })
      } catch {
        // Si la imagen remota no permite edición local, no se altera el diseño.
      }
      return
    }

    // Sin una foto seleccionada, conserva el borrador clásico de trazos.
    const point = points[0]!
    for (let i = this.page.nodes.length - 1; i >= 0; i--) {
      const node = this.page.nodes[i]!
      if (node.type !== 'path') continue
      const tolerance = node.strokeWidth / 2 + 8
      let hit = false
      for (let j = 1; j < node.points.length && !hit; j++) {
        const a = node.points[j - 1]!
        const b = node.points[j]!
        const ax = node.x + a.x
        const ay = node.y + a.y
        const bx = node.x + b.x
        const by = node.y + b.y
        const dx = bx - ax
        const dy = by - ay
        const lenSq = dx * dx + dy * dy
        const t = lenSq > 0 ? Math.max(0, Math.min(1, ((point.x - ax) * dx + (point.y - ay) * dy) / lenSq)) : 0
        if (Math.hypot(point.x - (ax + dx * t), point.y - (ay + dy * t)) <= tolerance) hit = true
      }
      if (hit) {
        this.handlers.onChange({ type: 'removeNode', pageId: this.page.id, nodeId: node.id })
        return
      }
    }
  }

  private handlePathCreated(path: Path): void {
    this.canvas.remove(path)
    if (!this.page || this.motionTime !== null) return
    // Los puntos se registraron durante el trazo con la conversión del
    // motor (clientes → página); el objeto temporal de Fabric se descarta.
    const pagePoints = this.drawingPoints
    this.drawingPoints = []
    if (pagePoints.length < 2) return
    const thinned =
      pagePoints.length > 900
        ? pagePoints.filter((_, i) => i % Math.ceil(pagePoints.length / 900) === 0)
        : pagePoints
    const minX = Math.min(...thinned.map((point) => point.x))
    const minY = Math.min(...thinned.map((point) => point.y))
    const maxX = Math.max(...thinned.map((point) => point.x))
    const maxY = Math.max(...thinned.map((point) => point.y))
    const node: PathNode = {
      id: createId('p'),
      type: 'path',
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.max(1, Math.round(maxX - minX)),
      height: Math.max(1, Math.round(maxY - minY)),
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      points: thinned.map((point) => ({
        x: Math.round((point.x - minX) * 10) / 10,
        y: Math.round((point.y - minY) * 10) / 10,
      })),
      stroke: this.drawColor,
      strokeWidth: this.drawWidth,
    }
    this.handlers.onChange({ type: 'addNode', pageId: this.page.id, node })
    this.handlers.onSelection([node.id])
  }

  /**
   * Reproduce las animaciones en el lienzo. Devuelve una función para cortar
   * la reproducción antes de que termine.
   */
  playMotion(duration?: number): () => void {
    this.stopMotion()
    const total =
      duration ?? Math.max(2.5, motionEndTime(this.page?.nodes ?? []) + 1.2)
    const started = performance.now()

    const tick = () => {
      const time = (performance.now() - started) / 1000
      if (time >= total) {
        this.motionFrame = 0
        this.setMotionTime(null)
        return
      }
      this.setMotionTime(time)
      this.motionFrame = requestAnimationFrame(tick)
    }

    this.setMotionTime(0)
    this.motionFrame = requestAnimationFrame(tick)
    return () => this.stopMotion()
  }

  stopMotion(): void {
    if (this.motionFrame) cancelAnimationFrame(this.motionFrame)
    this.motionFrame = 0
    if (this.motionTime !== null) this.setMotionTime(null)
  }

  /** Sustituye temporalmente la portada de un clip por su fotograma actual. */
  setVideoFrame(nodeId: string, video: HTMLVideoElement | null): void {
    const object = this.objects.get(nodeId)
    if (!(object instanceof FabricImage)) return
    const page = this.page
    const node = page?.nodes.find((item) => item.id === nodeId)
    if (!node || node.type !== 'image' || node.mediaType !== 'video') return
    const poster = this.elementCache.get(nodeId)
    if (video) {
      if (object.getElement() !== video) object.setElement(video)
    } else {
      if (poster && object.getElement() !== poster) object.setElement(poster)
      this.applyImage(object, node)
    }
    this.canvas.requestRenderAll()
  }

  /**
   * Graba las animaciones como video, en el navegador y sin servicios
   * externos. Mientras graba, el lienzo pasa al tamaño real de la página.
   */
  async recordMotion(options: {
    duration: number
    fps?: number
    quality?: VideoQuality
    onProgress?: (progress: number) => void
    /** Escenas (páginas) en orden; reemplaza a `duration` si viene. */
    scenes?: Array<{ page: Page; duration: number; transition?: 'none' | 'fade' }>
    /** Pistas de audio ya mezcladas para sumar al video. */
    audioTracks?: MediaStreamTrack[]
  }): Promise<RecordedVideo> {
    const doc = this.doc
    const page = this.page
    if (this.disposed || !doc || !page) throw new Error('No hay un diseño para grabar.')
    if (typeof MediaRecorder === 'undefined') throw new Error('Este navegador no graba video.')

    const mimeType = pickVideoMimeType()
    if (!mimeType) throw new Error('Este navegador no graba video.')
    // Las fotos que todavía están cargando no pueden faltar en el video.
    await this.whenImagesReady()

    const fps = options.fps ?? 30
    const quality = options.quality ?? defaultVideoQuality()
    const scenes =
      options.scenes && options.scenes.length > 0
        ? options.scenes
        : [{ page, duration: options.duration }]
    const totalDuration = scenes.reduce((sum, scene) => sum + scene.duration, 0)
    const firstPage = scenes[0]!.page
    const display = { width: this.viewWidth, height: this.viewHeight }
    const fit = Math.min(1, VIDEO_MAX_SIDE[quality] / Math.max(firstPage.width, firstPage.height))
    // Medidas pares: los reproductores de video las piden.
    const width = Math.max(2, Math.round((firstPage.width * fit) / 2) * 2)
    const height = Math.max(2, Math.round((firstPage.height * fit) / 2) * 2)

    this.stopMotion()
    this.recording = true
    this.internalRender(doc, width, height)
    this.fitWrapper(display.width, display.height)
    // Además de llevar los elementos a su primer cuadro, guarda la selección
    // del usuario para devolvérsela cuando termine la grabación.
    this.setMotionTime(0)

    // El video se captura desde un lienzo aparte, fuera de la pantalla. Si se
    // capturara el lienzo visible, la grabación dependería de que el navegador
    // esté redibujando la ventana y saldría entrecortada.
    let stream: MediaStream | undefined
    const chunks: Blob[] = []
    const clipVideos = new Map<string, Array<{
      node: ImageNode
      element: HTMLVideoElement
      url: string
      start: number
      end: number
      reverse: boolean
      capture?: MediaStream
    }>>()
    // `renderCanvas` dibuja el fondo y los elementos sobre cualquier contexto.
    // No está en los tipos públicos de Fabric, por eso el cast.
    const renderer = this.canvas as unknown as {
      renderCanvas: (context: CanvasRenderingContext2D, objects: FabricObject[]) => void
      skipControlsDrawing: boolean
    }

    try {
      const output = document.createElement('canvas')
      output.width = width
      output.height = height
      const outputContext = output.getContext('2d')
      if (!outputContext) throw new Error('No se pudo preparar el video.')
      renderer.skipControlsDrawing = true
      // Preparar los clips antes de iniciar MediaRecorder: agregar pistas de
      // audio después de recorder.start provoca InvalidModificationError.
      for (const scene of scenes) {
        const prepared: Array<{
          node: ImageNode
          element: HTMLVideoElement
          url: string
          start: number
          end: number
          reverse: boolean
          capture?: MediaStream
        }> = []
        for (const node of scene.page.nodes) {
          if (node.type !== 'image' || node.mediaType !== 'video' || !node.videoAssetId) continue
          const asset = await loadVideoAsset(node.videoAssetId)
          if (!asset) throw new Error(`No se encontró el clip "${node.id}" en este dispositivo.`)
          const url = URL.createObjectURL(asset.blob)
          const element = document.createElement('video')
          element.preload = 'auto'
          element.playsInline = true
          element.muted = node.videoMuted ?? false
          element.volume = node.videoVolume ?? 1
          element.src = url
          await new Promise<void>((resolve, reject) => {
            const timeout = window.setTimeout(() => reject(new Error('El clip tardó demasiado en cargarse.')), 15000)
            element.onloadedmetadata = () => { window.clearTimeout(timeout); resolve() }
            element.onerror = () => { window.clearTimeout(timeout); reject(new Error('No se pudo abrir uno de los clips.')) }
          })
          const start = clamp(node.videoTrimStart ?? 0, 0, Math.max(0, asset.duration - 0.05))
          const end = clamp(node.videoTrimEnd ?? asset.duration, start + 0.05, asset.duration)
          const reverse = node.videoReverse ?? false
          element.currentTime = reverse ? Math.max(start, end - 0.05) : start
          await new Promise<void>((resolve) => {
            if (element.readyState >= 2) { resolve(); return }
            const timeout = window.setTimeout(resolve, 5000)
            element.onseeked = () => { window.clearTimeout(timeout); resolve() }
          })
          let capture: MediaStream | undefined
          const capturable = element as HTMLVideoElement & { captureStream?: () => MediaStream }
          if (!element.muted && !reverse && typeof capturable.captureStream === 'function') {
            capture = capturable.captureStream()
          }
          prepared.push({ node, element, url, start, end, reverse, capture })
        }
        clipVideos.set(scene.page.id, prepared)
      }
      stream = output.captureStream(fps)
      for (const track of options.audioTracks ?? []) stream.addTrack(track)
      for (const prepared of clipVideos.values()) {
        for (const clip of prepared) {
          for (const track of clip.capture?.getAudioTracks() ?? []) stream.addTrack(track)
        }
      }
      const capture = stream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined
      const bitrate = quality === 'alta' ? 6_000_000 : quality === 'media' ? 3_500_000 : 2_000_000
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate })
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      }
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve()
      })

      recorder.start(500)
      const frameMs = 1000 / fps
      const transitionSeconds = 0.5
      let previousFrame: HTMLCanvasElement | null = null
      let elapsedBefore = 0
      for (const scene of scenes) {
        this.internalRender({ ...doc, pages: [scene.page] }, width, height)
        await this.whenImagesReady()
        this.setMotionTime(0)
        const sceneClips = clipVideos.get(scene.page.id) ?? []
        for (const clip of sceneClips) {
          clip.element.muted = clip.node.videoMuted ?? false
          clip.element.volume = clip.node.videoVolume ?? 1
          this.setVideoFrame(clip.node.id, clip.element)
          if (!clip.reverse) {
            clip.element.playbackRate = clip.node.videoPlaybackRate ?? 1
            await clip.element.play().catch(() => {})
          }
        }
        const currentFrame = document.createElement('canvas')
        currentFrame.width = width
        currentFrame.height = height
        const currentContext = currentFrame.getContext('2d')
        if (!currentContext) throw new Error('No se pudo preparar la transición.')
        const sceneStarted = performance.now()
        let last = sceneStarted
        let time = 0
        while (time < scene.duration) {
          // Ritmo fijo de cuadros por segundo, medido con el reloj: si el
          // equipo es lento, el video tiene menos cuadros pero dura lo mismo.
          await sleepUntil(last + frameMs)
          last = performance.now()
          time = Math.min(scene.duration, (last - sceneStarted) / 1000)
          this.setMotionTime(time)
          for (const clip of sceneClips) {
            if (clip.reverse) {
              const clipTime = Math.max(clip.start, clip.end - time * (clip.node.videoPlaybackRate ?? 1))
              if (Math.abs(clip.element.currentTime - clipTime) > 0.025) clip.element.currentTime = clipTime
            }
            this.setVideoFrame(clip.node.id, clip.element)
          }
          // Dibujo directo en el lienzo del video, sin pasar por la pantalla:
          // Fabric normalmente dibuja en el próximo cuadro de pantalla, y acá
          // hace falta que el cuadro ya esté pintado antes de pedir su captura.
          currentContext.clearRect(0, 0, width, height)
          const captionNodes = scene.page.nodes.filter(
            (node) => node.type === 'text' && node.videoCaption,
          )
          const captionIds = new Set(captionNodes.map((node) => node.id))
          const visibleObjects = this.canvas.getObjects().filter((object) => {
            const id = this.ids.get(object)
            return !id || !captionIds.has(id)
          })
          renderer.renderCanvas(currentContext, visibleObjects)
          const scaleY = height / scene.page.height
          const activeCaptions = captionNodes.filter(
            (node) => node.type === 'text' && time >= node.videoCaption!.start && time < node.videoCaption!.end,
          )
          if (activeCaptions.length > 0) {
            const caption = activeCaptions[activeCaptions.length - 1]!
            if (caption.type === 'text') {
              const padding = Math.max(10, Math.round(width * 0.018))
              const fontSize = Math.max(14, Math.round(Math.min(caption.fontSize * scaleY, height * 0.055)))
              const maxWidth = width * 0.86
              currentContext.font = `700 ${fontSize}px Arial, sans-serif`
              currentContext.textAlign = 'center'
              currentContext.textBaseline = 'middle'
              const words = caption.text.split(/\\s+/)
              const lines: string[] = []
              let line = ''
              for (const word of words) {
                const candidate = line ? `${line} ${word}` : word
                if (line && currentContext.measureText(candidate).width > maxWidth - padding * 2) {
                  lines.push(line)
                  line = word
                } else line = candidate
              }
              if (line) lines.push(line)
              const shownLines = lines.slice(0, 2)
              const lineHeight = fontSize * 1.2
              const boxHeight = shownLines.length * lineHeight + padding * 2
              const centerY = height - boxHeight * 0.72 - Math.max(18, height * 0.035)
              currentContext.fillStyle = 'rgba(10, 8, 14, 0.78)'
              currentContext.fillRect((width - maxWidth) / 2, centerY - boxHeight / 2, maxWidth, boxHeight)
              currentContext.fillStyle = '#ffffff'
              shownLines.forEach((text, index) => {
                currentContext.fillText(text, width / 2, centerY - ((shownLines.length - 1) * lineHeight) / 2 + index * lineHeight, maxWidth - padding * 2)
              })
            }
          }
          outputContext.clearRect(0, 0, width, height)
          const fadeProgress = scene.transition === 'fade' && previousFrame
            ? Math.min(1, time / transitionSeconds)
            : 1
          if (previousFrame && fadeProgress < 1) outputContext.drawImage(previousFrame, 0, 0)
          outputContext.globalAlpha = fadeProgress
          outputContext.drawImage(currentFrame, 0, 0)
          outputContext.globalAlpha = 1
          // Pide capturar el cuadro recién dibujado. Sin esto, el navegador
          // solo captura cuando redibuja la pantalla y el video queda entrecortado.
          capture?.requestFrame?.()
          options.onProgress?.((elapsedBefore + time) / totalDuration)
        }
        for (const clip of sceneClips) {
          clip.element.pause()
          this.setVideoFrame(clip.node.id, null)
        }
        const completedFrame = document.createElement('canvas')
        completedFrame.width = width
        completedFrame.height = height
        completedFrame.getContext('2d')?.drawImage(output, 0, 0)
        previousFrame = completedFrame
        elapsedBefore += scene.duration
      }
      // Un instante más con el cuadro final, así el reproductor no corta la
      // última animación.
      await new Promise((resolve) => setTimeout(resolve, 350))
      recorder.stop()
      await stopped
    } finally {
      for (const prepared of clipVideos.values()) {
        for (const clip of prepared) {
          clip.element.pause()
          clip.capture?.getTracks().forEach((track) => track.stop())
          URL.revokeObjectURL(clip.url)
        }
      }
      if (stream) {
        for (const streamTrack of stream.getTracks()) streamTrack.stop()
      }
      this.recording = false
      this.motionTime = null
      renderer.skipControlsDrawing = false
      if (!this.disposed) {
        this.internalRender(doc, display.width, display.height)
        this.setMotionTime(null)
      }
    }

    return {
      blob: new Blob(chunks, { type: mimeType.split(';')[0]! }),
      extension: mimeType.startsWith('video/mp4') ? 'mp4' : 'webm',
    }
  }

  dispose(): void {
    this.disposed = true
    this.stopAnimatedLoop()
    this.stopMotion()
    this.emitGuides([])
    this.canvas.upperCanvasEl.removeEventListener('wheel', this.handleWheel)
    this.objects.clear()
    this.canvas.dispose()
  }

  // --- internos -----------------------------------------------------------

  /**
   * Elementos animados (GIF/WebP): Fabric dibuja el frame actual en cada
   * repintado, así que mientras haya alguno en la página se repinta a
   * ~11 fps. Sin animados (o grabando video) no hay bucle: cero costo.
   */
  private updateAnimatedLoop(): void {
    const hasAnimated =
      !this.recording && this.page !== null && hasAnimatedImage(this.page.nodes)
    if (hasAnimated && this.animatedTimer === undefined && !this.disposed) {
      this.animatedTimer = window.setInterval(() => {
        if (this.disposed) {
          this.stopAnimatedLoop()
          return
        }
        this.canvas.requestRenderAll()
      }, 90)
    } else if (!hasAnimated) {
      this.stopAnimatedLoop()
    }
  }

  private stopAnimatedLoop(): void {
    if (this.animatedTimer !== undefined) {
      window.clearInterval(this.animatedTimer)
      this.animatedTimer = undefined
    }
  }

  private commitView(): void {
    if (this.disposed) return
    this.clampView()
    this.canvas.setViewportTransform([
      this.zoom,
      0,
      0,
      this.zoom,
      this.viewX,
      this.viewY,
    ])
    this.handlers.onView?.(this.zoom)
  }

  private clampView(): void {
    // El contenido (lienzo * zoom) siempre cubre la vista, así que el paneo
    // nunca deja ver vacío alrededor de la página.
    this.viewX = Math.min(0, Math.max(this.viewWidth - this.viewWidth * this.zoom, this.viewX))
    this.viewY = Math.min(0, Math.max(this.viewHeight - this.viewHeight * this.zoom, this.viewY))
  }

  /** Convierte un evento de mouse en coordenadas de página. */
  private pagePointFromEvent(event: {
    clientX?: number
    clientY?: number
    touches?: ArrayLike<{ clientX: number; clientY: number }>
  }): { x: number; y: number } {
    const rect = this.canvas.upperCanvasEl.getBoundingClientRect()
    const width = this.canvas.getWidth()
    const height = this.canvas.getHeight()
    if (!rect.width || !rect.height) return { x: 0, y: 0 }
    const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? 0
    const clientY = event.clientY ?? event.touches?.[0]?.clientY ?? 0
    const cx = ((clientX - rect.left) * width) / rect.width
    const cy = ((clientY - rect.top) * height) / rect.height
    return {
      x: (cx - this.viewX) / this.zoom / this.scale,
      y: (cy - this.viewY) / this.zoom / this.scale,
    }
  }

  private beginCropPan(nodeId: string, point: { x: number; y: number }): void {
    const node = this.page?.nodes.find((candidate) => candidate.id === nodeId)
    if (!node || node.type !== 'image') return
    const orig = {
      left: node.crop?.left ?? 0,
      top: node.crop?.top ?? 0,
      right: node.crop?.right ?? 0,
      bottom: node.crop?.bottom ?? 0,
    }
    this.cropPan = { nodeId, start: point, orig, current: { ...orig } }
    this.applying = true
    try {
      this.canvas.discardActiveObject()
    } finally {
      this.applying = false
    }
    this.canvas.skipTargetFind = true
  }

  private moveCropPan(point: { x: number; y: number }): void {
    const pan = this.cropPan
    const node = this.page?.nodes.find((candidate) => candidate.id === pan?.nodeId)
    const object = pan ? this.objects.get(pan.nodeId) : undefined
    if (!pan || !node || node.type !== 'image' || !object) return

    const totalX = pan.orig.left + pan.orig.right
    const totalY = pan.orig.top + pan.orig.bottom
    const left = clamp(pan.orig.left - (point.x - pan.start.x) / node.width, 0, totalX)
    const top = clamp(pan.orig.top - (point.y - pan.start.y) / node.height, 0, totalY)
    pan.current = { left, top, right: totalX - left, bottom: totalY - top }

    object.set({
      cropX: left * node.naturalWidth,
      cropY: top * node.naturalHeight,
    })
    object.dirty = true
    this.canvas.requestRenderAll()
  }

  private endCropPan(): void {
    const pan = this.cropPan
    if (!pan || !this.page) return
    this.cropPan = null
    this.canvas.skipTargetFind = false

    const changed =
      Math.abs(pan.current.left - pan.orig.left) > 0.001 ||
      Math.abs(pan.current.top - pan.orig.top) > 0.001
    if (changed) {
      this.handlers.onChange({
        type: 'updateNode',
        pageId: this.page.id,
        nodeId: pan.nodeId,
        patch: { crop: pan.current },
      })
    }
    this.setSelection([pan.nodeId])
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    // Ctrl + rueda (o el pellizco del trackpad, que llega como wheel con
    // ctrlKey) acerca y aleja. La rueda sola no hace nada: no hay scroll.
    if (!event.ctrlKey && !event.metaKey) return
    if (this.disposed) return
    event.preventDefault()

    const rect = this.canvas.upperCanvasEl.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const point = {
      x: ((event.clientX - rect.left) * this.canvas.getWidth()) / rect.width,
      y: ((event.clientY - rect.top) * this.canvas.getHeight()) / rect.height,
    }
    const factor = Math.exp(-event.deltaY * 0.01)
    this.setZoomAt(point, this.zoom * factor)
  }


  private emitGuides(guides: Guide[]): void {
    this.handlers.onGuides?.(guides)
  }

  private applyMotionToAll(): void {
    if (!this.page) return
    for (const node of this.page.nodes) {
      const object = this.objects.get(node.id)
      if (object) this.applyMotion(object, node)
    }
  }

  /**
   * Aplica el instante de animación actual sobre la posición normal del nodo.
   * Siempre parte del documento, así que se puede llamar cuadro por cuadro.
   */
  private applyMotion(object: FabricObject, node: SceneNode): void {
    const s = this.scale
    const keyed = this.motionTime === null ? null : keyframeAt(node.keyframes ?? undefined, this.motionTime)
    const frame = keyed ? { ...node, ...keyed } : node
    const state: MotionState =
      this.motionTime === null
        ? REST_MOTION
        : motionAt(node.animation ?? undefined, this.motionTime)

    // El grupo (o un objeto con sombras múltiples) se ubica por su centro
    // (origen de Fabric Group) y sin rotación propia: los hijos ya llevan la
    // rotación horneada en el documento.
    if (node.type === 'group' || this.effectWrappers.has(object)) {
      object.set({
        left: (frame.x + frame.width / 2 + state.dx * frame.width) * s,
        top: (frame.y + frame.height / 2 + state.dy * frame.height) * s,
        scaleX: state.scaleX ?? state.scale,
        scaleY: state.scaleY ?? state.scale,
        flipX: node.type === 'group' ? node.flipX === true : false,
        flipY: node.type === 'group' ? node.flipY === true : false,
        globalCompositeOperation:
          node.blendMode && node.blendMode !== 'normal' ? node.blendMode : 'source-over',
        angle: state.angle,
        opacity: state.opacity,
      })
      object.setCoords()
      return
    }

    // La imagen se estira al tamaño del nodo; las formas ya tienen su tamaño.
    let baseX = 1
    let baseY = 1
    if (node.type === 'svg') {
      baseX = (frame.width * s) / Math.max(1, node.naturalWidth)
      baseY = (frame.height * s) / Math.max(1, node.naturalHeight)
    } else if (node.type === 'image') {
      const naturalWidth = object.width || node.naturalWidth || 1
      const naturalHeight = object.height || node.naturalHeight || 1
      baseX = (frame.width * s) / naturalWidth
      baseY = (frame.height * s) / naturalHeight
    }

    object.set({
      left: (frame.x + state.dx * frame.width) * s,
      top: (frame.y + state.dy * frame.height) * s,
      scaleX: baseX * (state.scaleX ?? state.scale),
      scaleY: baseY * (state.scaleY ?? state.scale),
      flipX: node.flipX === true,
      flipY: node.flipY === true,
      angle: frame.rotation + state.angle,
      opacity: frame.opacity * state.opacity,
    })

    // Resplandor animado: sombra que pulsa alrededor del elemento.
    if (state.glow !== undefined || node.animation?.preset === 'glow') {
      const fillValue = (node as { fill?: unknown }).fill
      const glowColor =
        typeof fillValue === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(fillValue)
          ? fillValue
          : '#a855f7'
      object.set({
        shadow:
          state.glow !== undefined
            ? new Shadow({
                color: glowColor,
                blur: (4 + state.glow * 36) * s,
                offsetX: 0,
                offsetY: 0,
              })
            : makeShadow((node as { shadow?: TextShadow | null }).shadow, s),
      })
    }

    // Máquina de escribir: durante la reproducción se ven letras de a una.
    if (object instanceof Textbox && node.type === 'text') {
      if (state.textProgress !== undefined) {
        object.set(
          'text',
          node.text.slice(0, Math.ceil(state.textProgress * node.text.length)),
        )
      } else if (node.animation?.preset === 'typewriter') {
        object.set('text', node.text)
      }
    }
    object.setCoords()
  }

  /** Durante la animación no se dibuja el recuadro de selección. */
  private suspendSelection(): void {
    if (this.suspended) return
    this.suspended = this.canvas
      .getActiveObjects()
      .map((object) => this.ids.get(object))
      .filter((id): id is string => Boolean(id))
    this.applying = true
    try {
      this.canvas.discardActiveObject()
    } finally {
      this.applying = false
    }
    // Un clic en el lienzo no cambia la selección mientras se reproduce.
    this.canvas.skipTargetFind = true
  }

  private resumeSelection(): void {
    if (!this.suspended) return
    const ids = this.suspended
    this.suspended = null
    this.canvas.skipTargetFind = false
    this.setSelection(ids)
  }

  /**
   * Con el lienzo agrandado para grabar, se le devuelve en pantalla el tamaño
   * que tenía: el usuario ve el diseño igual que siempre.
   */
  private fitWrapper(width: number, height: number): void {
    const css = { width: `${width}px`, height: `${height}px` }
    if (this.canvas.wrapperEl) Object.assign(this.canvas.wrapperEl.style, css)
    Object.assign(this.canvas.lowerCanvasEl.style, css)
    Object.assign(this.canvas.upperCanvasEl.style, css)
  }

  /** Espera a que terminen de cargar las fotos, con tope de 5 segundos. */
  private async whenImagesReady(): Promise<void> {
    const deadline = performance.now() + 5000
    while (this.loadingImages.size > 0 && performance.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }

  /**
   * Imán del arrastre: acerca los bordes y centros del objeto a la página y a
   * los demás elementos. Devuelve guías para dibujar en pantalla.
   */
  private snapMoving(target?: FabricObject): void {
    if (!target || target instanceof ActiveSelection || !this.page) {
      this.emitGuides([])
      return
    }

    const rect = target.getBoundingRect()
    const xTargets = [0, (this.page.width * this.scale) / 2, this.page.width * this.scale]
    const yTargets = [0, (this.page.height * this.scale) / 2, this.page.height * this.scale]

    for (const other of this.canvas.getObjects()) {
      if (other === target || other.visible === false) continue
      const bounds = other.getBoundingRect()
      xTargets.push(bounds.left, bounds.left + bounds.width / 2, bounds.left + bounds.width)
      yTargets.push(bounds.top, bounds.top + bounds.height / 2, bounds.top + bounds.height)
    }

    const xEdges = [rect.left, rect.left + rect.width / 2, rect.left + rect.width]
    const yEdges = [rect.top, rect.top + rect.height / 2, rect.top + rect.height]
    const threshold = 8 / this.zoom

    const x = closestSnap(xEdges, xTargets, threshold)
    const y = closestSnap(yEdges, yTargets, threshold)
    const guides: Guide[] = []

    if (x) {
      target.set({ left: (target.left ?? 0) + x.delta })
      guides.push({ orientation: 'vertical', position: this.viewX + x.target * this.zoom })
    }
    if (y) {
      target.set({ top: (target.top ?? 0) + y.delta })
      guides.push({ orientation: 'horizontal', position: this.viewY + y.target * this.zoom })
    }
    if (guides.length > 0) target.setCoords()
    this.emitGuides(guides)
  }

  private upsert(node: SceneNode): void {
    if (node.type === 'group') {
      this.upsertGroup(node)
      return
    }

    if (node.type === 'text' && node.textVertical) {
      this.upsertVerticalText(node)
      return
    }

    if (node.type === 'chart') {
      this.upsertChart(node)
      return
    }

    if (node.type === 'table') {
      this.upsertTable(node)
      return
    }

    if (node.type === 'text' && node.textCurve) {
      this.upsertCurvedText(node)
      return
    }

    const bag = node as { shadows?: unknown; strokes?: unknown }
    const hasShadows = Array.isArray(bag.shadows) && bag.shadows.length > 0
    const hasStrokes = Array.isArray(bag.strokes) && bag.strokes.length > 0
    if (node.type !== 'image' && node.type !== 'svg' && node.type !== 'path' && (hasShadows || hasStrokes)) {
      this.upsertWithShadows(node)
      return
    }

    if (node.type === 'svg') {
      this.ensureSvg(node)
      const object = this.objects.get(node.id)
      if (object) this.applySvgObject(object, node)
      return
    }

    if (node.type === 'image') {
      this.ensureImage(node)
      const object = this.objects.get(node.id)
      if (object) this.applyImage(object, node)
      return
    }

    let object = this.objects.get(node.id)
    if (object && !this.matches(object, node)) {
      this.objects.delete(node.id)
      this.canvas.remove(object)
      object = undefined
    }

    if (!object) {
      object = this.createShape(node)
      this.ids.set(object, node.id)
      this.objects.set(node.id, object)
      this.canvas.add(object)
    }

    this.applyShape(object, node)
  }

  /**
   * Un grupo se reconstruye entero en cada render: Fabric no deja editar los
   * hijos de un Group ya creado de forma confiable. Si el grupo estaba
   * seleccionado, la selección se restaura sobre el objeto nuevo.
   */
  /**
   * Objeto con sombras adicionales: copias detrás (una por sombra extra) más
   * el objeto principal, agrupados como un solo elemento seleccionable.
   */
  private upsertWithShadows(
    node: Extract<SceneNode, { type: 'text' | 'rect' | 'ellipse' | 'star' | 'triangle' | 'heart' | 'diamond' }>,
  ): void {
    const existing = this.objects.get(node.id)
    const wasActive = Boolean(existing) && this.canvas.getActiveObject() === existing
    if (existing) {
      this.objects.delete(node.id)
      this.canvas.remove(existing)
    }

    const s = this.scale
    const centerX = (node.x + node.width / 2) * s
    const centerY = (node.y + node.height / 2) * s
    const kids: FabricObject[] = []

    const outlines = [...('strokes' in node ? node.strokes ?? [] : [])].sort(
      (a, b) => b.width - a.width,
    )
    for (const outline of outlines) {
      const copyNode = {
        ...node,
        stroke: outline.color,
        strokeWidth: outline.width,
        shadow: null,
      } as unknown as SceneNode
      ;(copyNode as { fillGradient?: unknown }).fillGradient = null
      const copy = this.createShape(copyNode)
      this.applyShape(copy, copyNode)
      copy.set({
        fill: outline.color,
        stroke: outline.color,
        selectable: false,
        evented: false,
      })
      kids.push(copy)
    }

    const extras = node.shadows ?? []
    for (let i = extras.length - 1; i >= 0; i -= 1) {
      const extra = extras[i]!
      const copyNode = { ...node, shadow: extra }
      const copy = this.createShape(copyNode)
      this.applyShape(copy, copyNode)
      copy.set({
        fill: extra.color,
        stroke: null,
        shadow: makeShadow(extra, s),
        left: (copy.left ?? 0) + extra.offsetX * s,
        top: (copy.top ?? 0) + extra.offsetY * s,
        selectable: false,
        evented: false,
      })
      kids.push(copy)
    }

    const main = this.createShape(node)
    this.applyShape(main, node)
    kids.push(main)

    for (const kid of kids) {
      kid.set({ left: (kid.left ?? 0) - centerX, top: (kid.top ?? 0) - centerY })
    }

    const group = new Group(kids, {
      left: centerX,
      top: centerY,
      originX: 'center',
      originY: 'center',
      angle: 0,
      scaleX: 1,
      scaleY: 1,
    })
    this.effectWrappers.add(group)
    this.ids.set(group, node.id)
    this.objects.set(node.id, group)
    group.set({
      selectable: !node.locked,
      evented: true,
      cornerSize: 12,
      touchCornerSize: 32,
      transparentCorners: false,
      cornerColor: '#a855f7',
      cornerStrokeColor: '#ffffff',
      borderColor: '#a855f7',
      borderScaleFactor: 1.5,
    })
    this.applyMotion(group, node)
    this.canvas.add(group)

    if (wasActive) {
      this.applying = true
      try {
        this.canvas.setActiveObject(group)
      } finally {
        this.applying = false
      }
    }
  }

  /** Texto curvo: letras sobre un arco, agrupadas como un solo objeto. */
  private upsertCurvedText(node: Extract<SceneNode, { type: 'text' }>): void {
    const existing = this.objects.get(node.id)
    const wasActive = Boolean(existing) && this.canvas.getActiveObject() === existing
    if (existing) {
      this.objects.delete(node.id)
      this.canvas.remove(existing)
    }

    const group = this.buildCurvedText(node)
    this.ids.set(group, node.id)
    this.objects.set(node.id, group)
    this.applyCurvedGroup(group, node)
    this.canvas.add(group)

    if (wasActive) {
      this.applying = true
      try {
        this.canvas.setActiveObject(group)
      } finally {
        this.applying = false
      }
    }
  }

  private buildCurvedText(node: Extract<SceneNode, { type: 'text' }>): Group {
    const s = this.scale
    const centerX = (node.x + node.width / 2) * s
    const centerY = (node.y + node.height / 2) * s
    const radius = Math.max(10, (node.textCurve?.radius ?? 200) * s)
    const fontSize = node.fontSize * s
    const spacing = (node.letterSpacing ?? 0) * s

    const measureCtx = document.createElement('canvas').getContext('2d')
    if (measureCtx) {
      measureCtx.font = `${node.fontStyle} ${node.fontWeight} ${fontSize}px ${node.fontFamily}`
    }
    const chars = [...node.text]
    const advances = chars.map((char) =>
      char === ' ' ? fontSize * 0.3 + spacing : (measureCtx?.measureText(char).width ?? fontSize * 0.6) + spacing,
    )
    const totalAngle = advances.reduce((sum, advance) => sum + advance / radius, 0)
    const rotationRad = (node.rotation * Math.PI) / 180
    let cursor = -Math.PI / 2 + rotationRad - totalAngle / 2

    const kids: FabricObject[] = []
    chars.forEach((char, index) => {
      const advance = advances[index]!
      const mid = cursor + advance / radius / 2
      cursor += advance / radius
      if (char === ' ') return
      const x = centerX + Math.cos(mid) * radius
      const y = centerY + Math.sin(mid) * radius
      const letter = new FabricText(char, {
        fontSize,
        fontFamily: node.fontFamily,
        fontWeight: node.fontWeight,
        fontStyle: node.fontStyle,
        fill: fillOf(node),
        stroke: node.strokeWidth && node.strokeWidth > 0 ? node.stroke ?? null : null,
        strokeWidth: (node.strokeWidth ?? 0) * s,
        paintFirst: 'stroke',
        shadow: makeShadow(node.shadow, s),
        textDecorationColor: node.textDecorationColor ?? undefined,
        underline: node.underline === true,
        linethrough: node.linethrough === true,
        overline: node.overline === true,
        originX: 'center',
        originY: 'center',
        left: x - centerX,
        top: y - centerY,
        angle: (mid * 180) / Math.PI + 90,
        opacity: node.opacity,
      })
      kids.push(letter)
    })

    return new Group(kids, {
      left: centerX,
      top: centerY,
      originX: 'center',
      originY: 'center',
      angle: 0,
      scaleX: 1,
      scaleY: 1,
    })
  }

  private applyCurvedGroup(group: Group, node: Extract<SceneNode, { type: 'text' }>): void {
    const s = this.scale
    const state =
      this.motionTime === null
        ? REST_MOTION
        : motionAt(node.animation ?? undefined, this.motionTime)
    group.set({
      originX: 'center',
      originY: 'center',
      left: (node.x + node.width / 2 + state.dx * node.width) * s,
      top: (node.y + node.height / 2 + state.dy * node.height) * s,
      scaleX: state.scale,
      scaleY: state.scale,
      flipX: node.flipX === true,
      flipY: node.flipY === true,
      angle: state.angle,
      opacity: state.opacity,
      visible: node.visible,
      selectable: !node.locked,
      evented: true,
      cornerSize: 12,
      touchCornerSize: 32,
      transparentCorners: false,
      cornerColor: '#a855f7',
      cornerStrokeColor: '#ffffff',
      borderColor: '#a855f7',
      borderScaleFactor: 1.5,
    })
    group.setCoords()
  }

  /** Texto vertical: letras apiladas de arriba hacia abajo, como un solo objeto. */
  private upsertVerticalText(node: Extract<SceneNode, { type: 'text' }>): void {
    const existing = this.objects.get(node.id)
    const wasActive = Boolean(existing) && this.canvas.getActiveObject() === existing
    if (existing) {
      this.objects.delete(node.id)
      this.canvas.remove(existing)
    }

    const group = this.buildVerticalText(node)
    this.ids.set(group, node.id)
    this.objects.set(node.id, group)
    this.applyVerticalGroup(group, node)
    this.canvas.add(group)

    if (wasActive) {
      this.applying = true
      try {
        this.canvas.setActiveObject(group)
      } finally {
        this.applying = false
      }
    }
  }

  private buildVerticalText(node: Extract<SceneNode, { type: 'text' }>): Group {
    const s = this.scale
    const centerX = (node.x + node.width / 2) * s
    const centerY = (node.y + node.height / 2) * s
    const fontSize = node.fontSize * s
    const advance = fontSize * node.lineHeight + (node.letterSpacing ?? 0) * s
    const chars = [...node.text]
    const total = advance * chars.length

    const kids: FabricObject[] = []
    chars.forEach((char, index) => {
      if (char === ' ') return
      const letter = new FabricText(char, {
        fontSize,
        fontFamily: node.fontFamily,
        fontWeight: node.fontWeight,
        fontStyle: node.fontStyle,
        fill: fillOf(node),
        stroke: node.strokeWidth && node.strokeWidth > 0 ? node.stroke ?? null : null,
        strokeWidth: (node.strokeWidth ?? 0) * s,
        paintFirst: 'stroke',
        shadow: makeShadow(node.shadow, s),
        textDecorationColor: node.textDecorationColor ?? undefined,
        underline: node.underline === true,
        linethrough: node.linethrough === true,
        overline: node.overline === true,
        originX: 'center',
        originY: 'center',
        left: 0,
        top: -total / 2 + advance * (index + 0.5),
        angle: 0,
        opacity: node.opacity,
      })
      kids.push(letter)
    })

    return new Group(kids, {
      left: centerX,
      top: centerY,
      originX: 'center',
      originY: 'center',
      angle: 0,
      scaleX: 1,
      scaleY: 1,
    })
  }

  private applyVerticalGroup(
    group: Group,
    node: Extract<SceneNode, { type: 'text' }> | TableNode | ChartNode,
  ): void {
    const s = this.scale
    const state =
      this.motionTime === null
        ? REST_MOTION
        : motionAt(node.animation ?? undefined, this.motionTime)
    group.set({
      originX: 'center',
      originY: 'center',
      left: (node.x + node.width / 2 + state.dx * node.width) * s,
      top: (node.y + node.height / 2 + state.dy * node.height) * s,
      scaleX: state.scaleX ?? state.scale,
      scaleY: state.scaleY ?? state.scale,
      flipX: node.flipX === true,
      flipY: node.flipY === true,
      angle: node.rotation + state.angle,
      opacity: state.opacity,
      visible: node.visible,
      selectable: !node.locked,
      evented: true,
      cornerSize: 12,
      touchCornerSize: 32,
      transparentCorners: false,
      cornerColor: '#a855f7',
      cornerStrokeColor: '#ffffff',
      borderColor: '#a855f7',
      borderScaleFactor: 1.5,
    })
    group.setCoords()
  }

  /** Tabla editable: celdas como rectángulos con su texto, en un grupo. */
  private upsertTable(node: TableNode): void {
    const existing = this.objects.get(node.id)
    const wasActive = Boolean(existing) && this.canvas.getActiveObject() === existing
    if (existing) {
      this.objects.delete(node.id)
      this.canvas.remove(existing)
    }

    const group = this.buildTable(node)
    this.effectWrappers.add(group)
    this.ids.set(group, node.id)
    this.objects.set(node.id, group)
    this.applyVerticalGroup(group, node)
    this.canvas.add(group)

    if (wasActive) {
      this.applying = true
      try {
        this.canvas.setActiveObject(group)
      } finally {
        this.applying = false
      }
    }
  }

  private buildTable(node: TableNode): Group {
    const s = this.scale
    const centerX = (node.x + node.width / 2) * s
    const centerY = (node.y + node.height / 2) * s
    const totalW = node.width * s
    const totalH = node.height * s
    const cellW = totalW / Math.max(1, node.cols)
    const cellH = totalH / Math.max(1, node.rows)
    const fontSize = (node.fontSize ?? 28) * s
    const headerText =
      node.textColor && node.textColor.toLowerCase() !== '#241d2e'
        ? node.textColor
        : '#ffffff'

    const kids: FabricObject[] = []
    for (let row = 0; row < node.rows; row++) {
      for (let col = 0; col < node.cols; col++) {
        const cx = -totalW / 2 + cellW * (col + 0.5)
        const cy = -totalH / 2 + cellH * (row + 0.5)
        kids.push(
          new Rect({
            left: cx,
            top: cy,
            width: Math.max(1, cellW - Math.max(1, s)),
            height: Math.max(1, cellH - Math.max(1, s)),
            originX: 'center',
            originY: 'center',
            fill: row === 0 ? node.headerFill ?? '#241d2e' : node.cellFill ?? '#ffffff',
            stroke: '#d8d3e8',
            strokeWidth: Math.max(1, s),
          }),
        )
        const cellText = node.cells[row * node.cols + col] ?? ''
        if (cellText) {
          kids.push(
            new Textbox(cellText, {
              left: cx,
              top: cy,
              width: Math.max(8, cellW * 0.92),
              originX: 'center',
              originY: 'center',
              fontSize,
              fontFamily: 'Montserrat',
              fontWeight: row === 0 ? 700 : 400,
              textAlign: 'center',
              fill: row === 0 ? headerText : node.textColor ?? '#241d2e',
            }),
          )
        }
      }
    }

    return new Group(kids, {
      left: centerX,
      top: centerY,
      originX: 'center',
      originY: 'center',
      angle: 0,
      scaleX: 1,
      scaleY: 1,
    })
  }

  /** Gráfico de barras: barras con valor arriba y etiqueta abajo. */
  private upsertChart(node: ChartNode): void {
    const existing = this.objects.get(node.id)
    const wasActive = Boolean(existing) && this.canvas.getActiveObject() === existing
    if (existing) {
      this.objects.delete(node.id)
      this.canvas.remove(existing)
    }

    const group = this.buildChart(node)
    this.effectWrappers.add(group)
    this.ids.set(group, node.id)
    this.objects.set(node.id, group)
    this.applyVerticalGroup(group, node)
    this.canvas.add(group)

    if (wasActive) {
      this.applying = true
      try {
        this.canvas.setActiveObject(group)
      } finally {
        this.applying = false
      }
    }
  }

  private buildChart(node: ChartNode): Group {
    const s = this.scale
    const centerX = (node.x + node.width / 2) * s
    const centerY = (node.y + node.height / 2) * s
    const totalW = node.width * s
    const totalH = node.height * s
    const fontSize = (node.fontSize ?? 26) * s
    const labelH = Math.max(fontSize * 1.6, totalH * 0.14)
    const plotTop = -totalH / 2
    const baseline = totalH / 2 - labelH
    const plotH = baseline - plotTop
    const plotW = totalW * 0.92
    const plotX = -plotW / 2
    const count = Math.max(1, node.values.length)
    const slotW = plotW / count
    const barW = slotW * 0.62
    const maxValue = Math.max(1, ...node.values)
    const barColor = node.barColor ?? '#7c5cff'
    const textColor = node.textColor ?? '#241d2e'

    const kids: FabricObject[] = []
    kids.push(
      new Rect({
        left: 0,
        top: baseline,
        width: plotW,
        height: Math.max(1, s),
        originX: 'center',
        originY: 'center',
        fill: textColor,
      }),
    )
    node.values.forEach((value, index) => {
      const barH = Math.max(1, (value / maxValue) * plotH)
      const cx = plotX + slotW * (index + 0.5)
      kids.push(
        new Rect({
          left: cx,
          top: baseline - barH / 2,
          width: barW,
          height: barH,
          originX: 'center',
          originY: 'center',
          fill: barColor,
          rx: Math.min(barW / 3, 6 * s),
          ry: Math.min(barW / 3, 6 * s),
        }),
      )
      kids.push(
        new Textbox(String(Math.round(value * 10) / 10), {
          left: cx,
          top: baseline - barH - fontSize * 0.9,
          width: Math.max(8, slotW * 0.95),
          originX: 'center',
          originY: 'center',
          fontSize,
          fontFamily: 'Montserrat',
          fontWeight: 700,
          textAlign: 'center',
          fill: textColor,
        }),
      )
      kids.push(
        new Textbox(node.labels[index] ?? '', {
          left: cx,
          top: baseline + labelH / 2,
          width: Math.max(8, slotW * 0.95),
          originX: 'center',
          originY: 'center',
          fontSize: fontSize * 0.85,
          fontFamily: 'Montserrat',
          textAlign: 'center',
          fill: textColor,
        }),
      )
    })

    return new Group(kids, {
      left: centerX,
      top: centerY,
      originX: 'center',
      originY: 'center',
      angle: 0,
      scaleX: 1,
      scaleY: 1,
    })
  }

  private upsertGroup(node: GroupNode): void {
    const existing = this.objects.get(node.id)
    const wasActive = Boolean(existing) && this.canvas.getActiveObject() === existing
    if (existing) {
      this.objects.delete(node.id)
      this.canvas.remove(existing)
    }

    const group = this.buildGroupObject(node)
    this.ids.set(group, node.id)
    this.objects.set(node.id, group)
    this.applyGroup(group, node)
    this.canvas.add(group)

    if (wasActive) {
      this.applying = true
      try {
        this.canvas.setActiveObject(group)
      } finally {
        this.applying = false
      }
    }
  }

  private buildGroupObject(node: GroupNode): Group {
    const s = this.scale
    const centerX = (node.x + node.width / 2) * s
    const centerY = (node.y + node.height / 2) * s
    const kids: FabricObject[] = []

    for (const child of node.children) {
      if (child.type === 'group') {
        const sub = this.buildGroupObject(child)
        sub.set({
          left: (child.x + child.width / 2) * s - centerX,
          top: (child.y + child.height / 2) * s - centerY,
          opacity: (sub.opacity ?? 1) * (node.opacity ?? 1),
        })
        kids.push(sub)
        continue
      }

      if (child.type === 'svg') {
        const element = this.elementCache.get(child.id)
        if (!element) {
          this.ensureSvg(child)
          continue
        }
        const object = new FabricImage(element)
        this.applySvgObject(object, child)
        object.set({
          left: (object.left ?? 0) - centerX,
          top: (object.top ?? 0) - centerY,
          opacity: (object.opacity ?? 1) * (node.opacity ?? 1),
        })
        kids.push(object)
        continue
      }

      if (child.type === 'image') {
        const element = this.elementCache.get(child.id)
        if (!element) {
          // Todavía cargando: entra cuando termine (ver ensureImage).
          this.ensureImage(child)
          continue
        }
        const object = new FabricImage(element)
        this.applyImage(object, child)
        object.set({
          left: (object.left ?? 0) - centerX,
          top: (object.top ?? 0) - centerY,
          opacity: (object.opacity ?? 1) * (node.opacity ?? 1),
        })
        kids.push(object)
        continue
      }

      const object = this.createShape(child)
      this.applyShape(object, child)
      object.set({
        left: (object.left ?? 0) - centerX,
        top: (object.top ?? 0) - centerY,
        opacity: (object.opacity ?? 1) * (node.opacity ?? 1),
      })
      kids.push(object)
    }

    return new Group(kids, {
      left: centerX,
      top: centerY,
      originX: 'center',
      originY: 'center',
      angle: 0,
      scaleX: 1,
      scaleY: 1,
    })
  }

  private applyGroup(group: Group, node: GroupNode): void {
    group.set({
      originX: 'center',
      originY: 'center',
      angle: 0,
      scaleX: 1,
      scaleY: 1,
      visible: node.visible,
      selectable: !node.locked,
      evented: true,
      cornerSize: 12,
      touchCornerSize: 32,
      transparentCorners: false,
      cornerColor: '#a855f7',
      cornerStrokeColor: '#ffffff',
      borderColor: '#a855f7',
      borderScaleFactor: 1.5,
    })
    this.applyMotion(group, node)
  }

  private matches(object: FabricObject, node: SceneNode): boolean {
    switch (node.type) {
      case 'text':
        return object instanceof Textbox
      case 'rect':
        return object instanceof Rect
      case 'ellipse':
        return object instanceof Ellipse
      case 'star':
        return object instanceof Rect
      case 'triangle':
        return object instanceof Rect
      case 'heart':
        return object instanceof Rect
      case 'diamond':
        return object instanceof Rect
      case 'group':
        return object instanceof Group && !(object instanceof ActiveSelection)
      case 'chart':
        return object instanceof Group && !(object instanceof ActiveSelection)
      case 'table':
        return object instanceof Group && !(object instanceof ActiveSelection)
      case 'svg':
        return object instanceof FabricImage
      case 'path':
        return object instanceof Polyline
      default:
        return object instanceof FabricImage
    }
  }

  private createShape(node: SceneNode): FabricObject {
    const s = this.scale
    switch (node.type) {
      case 'text':
        return new Textbox(node.text, {
          width: Math.max(8, node.width * s),
          fontSize: node.fontSize * s,
          fontFamily: node.fontFamily,
          fontWeight: node.fontWeight,
          fontStyle: node.fontStyle,
          textAlign: node.textAlign,
          lineHeight: node.lineHeight,
          fill: fillOf(node),
          originX: 'left',
          originY: 'top',
        })
      case 'rect':
        return new Rect({
          width: node.width * s,
          height: node.height * s,
          rx: node.radius * s,
          ry: node.radius * s,
          fill: fillOf(node),
          stroke: node.stroke,
          strokeWidth: node.strokeWidth * s,
          originX: 'left',
          originY: 'top',
        })
      case 'ellipse':
        return new Ellipse({
          rx: (node.width * s) / 2,
          ry: (node.height * s) / 2,
          fill: fillOf(node),
          stroke: node.stroke,
          strokeWidth: node.strokeWidth * s,
          originX: 'left',
          originY: 'top',
        })
      case 'star':
        // La estrella es un rectángulo recortado; el recorte va en applyShape.
        return new Rect({
          width: node.width * s,
          height: node.height * s,
          rx: 0,
          ry: 0,
          fill: fillOf(node),
          stroke: node.stroke,
          strokeWidth: node.strokeWidth * s,
          originX: 'left',
          originY: 'top',
        })
      case 'triangle':
        // El triángulo es un rectángulo recortado; el recorte va en applyShape.
        return new Rect({
          width: node.width * s,
          height: node.height * s,
          rx: 0,
          ry: 0,
          fill: fillOf(node),
          stroke: node.stroke,
          strokeWidth: node.strokeWidth * s,
          originX: 'left',
          originY: 'top',
        })
      case 'heart':
        // El corazón es un rectángulo recortado; el recorte va en applyShape.
        return new Rect({
          width: node.width * s,
          height: node.height * s,
          rx: 0,
          ry: 0,
          fill: fillOf(node),
          stroke: node.stroke,
          strokeWidth: node.strokeWidth * s,
          originX: 'left',
          originY: 'top',
        })
      case 'diamond':
        // El rombo es un rectángulo recortado; el recorte va en applyShape.
        return new Rect({
          width: node.width * s,
          height: node.height * s,
          rx: 0,
          ry: 0,
          fill: fillOf(node),
          stroke: node.stroke,
          strokeWidth: node.strokeWidth * s,
          originX: 'left',
          originY: 'top',
        })
      case 'path':
        return new Polyline([], {
          fill: 'rgba(0,0,0,0)',
          strokeLineJoin: 'round',
          strokeLineCap: 'round',
          originX: 'left',
          originY: 'top',
        })
      default:
        throw new Error(`Tipo de nodo sin forma: ${node.type}`)
    }
  }

  /** Patrón de imagen para rellenar letras; carga la foto la primera vez. */
  private patternFor(src: string, targetHeight: number): Pattern | undefined {
    const cached = this.fillImageCache.get(src)
    if (!cached) {
      if (!this.fillImageLoading.has(src)) {
        this.fillImageLoading.add(src)
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.onload = () => {
          this.fillImageCache.set(src, image)
          this.fillImageLoading.delete(src)
          if (!this.disposed && this.doc) {
            // Recién ahora el patrón existe: se re-aplica sobre el lienzo.
            this.internalRender(this.doc, this.viewWidth, this.viewHeight)
            this.canvas.requestRenderAll()
          }
        }
        image.onerror = () => {
          this.fillImageLoading.delete(src)
        }
        image.src = src
      }
      return undefined
    }
    const scale = targetHeight / Math.max(1, cached.naturalHeight)
    return new Pattern({
      source: cached,
      repeat: 'repeat',
      patternTransform: [scale, 0, 0, scale, 0, 0],
    })
  }

  private applyBase(object: FabricObject, node: SceneNode): void {
    object.set({
      left: node.x * this.scale,
      top: node.y * this.scale,
      // Las imágenes de Fabric nacen con origen en el centro; el documento
      // guarda la esquina superior izquierda. Sin esto, se dibujan corridas.
      originX: 'left',
      originY: 'top',
      angle: node.rotation,
      opacity: node.opacity,
      globalCompositeOperation:
        node.blendMode && node.blendMode !== 'normal' ? node.blendMode : 'source-over',
      visible: node.visible,
      selectable: !node.locked,
      evented: true,
      // Controles grandes y visibles: en el celular el dedo necesita más área.
      cornerSize: 12,
      touchCornerSize: 32,
      transparentCorners: false,
      cornerColor: '#a855f7',
      cornerStrokeColor: '#ffffff',
      borderColor: '#a855f7',
      borderScaleFactor: 1.5,
    })
    // Esquinas y lados: las esquinas escalan parejo y los lados estiran
    // solo el ancho o solo el alto, como en el editor de referencia.
    // Fabric cachea el recuadro de colisión. Sin esto, un objeto creado en 0,0
    // y movido por código sigue "escuchando" los clics en su posición vieja.
    object.setCoords()
  }

  private applyShape(object: FabricObject, node: SceneNode): void {
    const s = this.scale
    this.applyBase(object, node)

    if (node.type === 'path' && object instanceof Polyline) {
      object.set({
        scaleX: 1,
        scaleY: 1,
        points: node.points.map((point) => ({ x: point.x * s, y: point.y * s })),
        fill: node.fill ?? 'rgba(0,0,0,0)',
        stroke: node.stroke,
        strokeWidth: node.strokeWidth * s,
        strokeLineJoin: 'round',
        strokeLineCap: 'round',
        shadow: makeShadow(node.shadow, s),
      })
      object.dirty = true
      this.applyMotion(object, node)
      return
    }

    if (node.type === 'text' && object instanceof Textbox) {
      object.set({ scaleX: 1, scaleY: 1 })
      object.set({
        width: Math.max(8, node.width * s),
        text: node.text,
        fontSize: node.fontSize * s,
        fontFamily: node.fontFamily,
        fontWeight: node.fontWeight,
        fontStyle: node.fontStyle,
        textAlign: node.textAlign,
        lineHeight: node.lineHeight,
        underline: node.underline === true,
        linethrough: node.linethrough === true,
        overline: node.overline === true,
        textDecorationColor: node.textDecorationColor ?? undefined,
        // Fabric mide el espaciado en milésimas del tamaño de fuente.
        charSpacing: ((node.letterSpacing ?? 0) / node.fontSize) * 1000,
        textBackgroundColor: node.textBackground ?? '',
        fill: node.fillImageSrc
          ? (this.patternFor(node.fillImageSrc, node.height * s) ?? fillOf(node))
          : fillOf(node),
        stroke: node.strokeWidth && node.strokeWidth > 0 ? node.stroke ?? null : null,
        strokeWidth: (node.strokeWidth ?? 0) * s,
        paintFirst: 'stroke',
        shadow: makeShadow(node.shadow, s),
      })
      this.applyMotion(object, node)
      return
    }

    if (node.type === 'rect' && object instanceof Rect) {
      object.set({
        scaleX: 1,
        scaleY: 1,
        width: node.width * s,
        height: node.height * s,
        rx: node.radius * s,
        ry: node.radius * s,
        fill: fillOf(node),
        stroke: node.stroke,
        strokeWidth: node.strokeWidth * s,
        shadow: makeShadow(node.shadow, s),
      })
      this.applyMotion(object, node)
      return
    }

    if (node.type === 'star' && object instanceof Rect) {
      const stroke = node.strokeWidth * s
      object.set({
        scaleX: 1,
        scaleY: 1,
        width: node.width * s,
        height: node.height * s,
        rx: 0,
        ry: 0,
        fill: fillOf(node),
        stroke: node.stroke,
        strokeWidth: stroke,
        shadow: makeShadow(node.shadow, s),
        // El recorte se achica medio borde para que el trazo no se corte.
        clipPath: new Polygon(
          starPoints(Math.max(1, node.width * s - stroke), Math.max(1, node.height * s - stroke)),
          { originX: 'center', originY: 'center', left: 0, top: 0 },
        ),
      })
      object.dirty = true
      this.applyMotion(object, node)
      return
    }

    if (node.type === 'triangle' && object instanceof Rect) {
      const stroke = node.strokeWidth * s
      object.set({
        scaleX: 1,
        scaleY: 1,
        width: node.width * s,
        height: node.height * s,
        rx: 0,
        ry: 0,
        fill: fillOf(node),
        stroke: node.stroke,
        strokeWidth: stroke,
        shadow: makeShadow(node.shadow, s),
        // El recorte se achica medio borde para que el trazo no se corte.
        clipPath: new Polygon(
          trianglePoints(Math.max(1, node.width * s - stroke), Math.max(1, node.height * s - stroke)),
          { originX: 'center', originY: 'center', left: 0, top: 0 },
        ),
      })
      object.dirty = true
      this.applyMotion(object, node)
      return
    }

    if (node.type === 'heart' && object instanceof Rect) {
      const stroke = node.strokeWidth * s
      object.set({
        scaleX: 1,
        scaleY: 1,
        width: node.width * s,
        height: node.height * s,
        rx: 0,
        ry: 0,
        fill: fillOf(node),
        stroke: node.stroke,
        strokeWidth: stroke,
        shadow: makeShadow(node.shadow, s),
        // El recorte se achica medio borde para que el trazo no se corte.
        clipPath: new Path(HEART_PATH, {
          originX: 'center',
          originY: 'center',
          left: 0,
          top: 0,
          scaleX: Math.max(1, node.width * s - stroke) / 100,
          scaleY: Math.max(1, node.height * s - stroke) / 100,
        }),
      })
      object.dirty = true
      this.applyMotion(object, node)
      return
    }

    if (node.type === 'diamond' && object instanceof Rect) {
      const stroke = node.strokeWidth * s
      object.set({
        scaleX: 1,
        scaleY: 1,
        width: node.width * s,
        height: node.height * s,
        rx: 0,
        ry: 0,
        fill: fillOf(node),
        stroke: node.stroke,
        strokeWidth: stroke,
        shadow: makeShadow(node.shadow, s),
        // El recorte se achica medio borde para que el trazo no se corte.
        clipPath: new Polygon(
          diamondPoints(Math.max(1, node.width * s - stroke), Math.max(1, node.height * s - stroke)),
          { originX: 'center', originY: 'center', left: 0, top: 0 },
        ),
      })
      object.dirty = true
      this.applyMotion(object, node)
      return
    }

    if (node.type === 'ellipse' && object instanceof Ellipse) {
      object.set({
        scaleX: 1,
        scaleY: 1,
        rx: (node.width * s) / 2,
        ry: (node.height * s) / 2,
        fill: fillOf(node),
        stroke: node.stroke,
        strokeWidth: node.strokeWidth * s,
        shadow: makeShadow(node.shadow, s),
      })
      this.applyMotion(object, node)
    }
  }

  private applyImage(object: FabricObject, node: ImageNode): void {
    this.applyBase(object, node)

    // Recorte: cropX/cropY es el desplazamiento dentro de la foto original y
    // width/height de Fabric pasa a ser el tamaño visible recortado.
    const naturalWidth = node.naturalWidth || 1
    const naturalHeight = node.naturalHeight || 1
    let left = clamp(node.crop?.left ?? 0, 0, 0.95)
    let right = clamp(node.crop?.right ?? 0, 0, 0.95)
    let top = clamp(node.crop?.top ?? 0, 0, 0.95)
    let bottom = clamp(node.crop?.bottom ?? 0, 0, 0.95)
    if (left + right > 0.95) {
      const factor = 0.95 / (left + right)
      left *= factor
      right *= factor
    }
    if (top + bottom > 0.95) {
      const factor = 0.95 / (top + bottom)
      top *= factor
      bottom *= factor
    }
    const visibleWidth = Math.max(1, naturalWidth * (1 - left - right))
    const visibleHeight = Math.max(1, naturalHeight * (1 - top - bottom))

    object.set({
      width: visibleWidth,
      height: visibleHeight,
      cropX: left * naturalWidth,
      cropY: top * naturalHeight,
      flipX: node.flipX === true,
      flipY: node.flipY === true,
      shadow: makeShadow(node.shadow, this.scale),
      clipPath:
        (node.clipPathData
          ? makePathClip(node.clipPathData, visibleWidth, visibleHeight)
          : undefined) ??
        makeFrameClip(node.frameShape, visibleWidth, visibleHeight) ??
        (node.radius && node.radius > 0
          ? makeRoundedClip(node.radius, node.width, visibleWidth, visibleHeight)
          : undefined),
    })
    object.dirty = true
    this.applyImageFilters(object, node)
    // La escala y la posición finales (con animación, si la hay) salen de acá.
    this.applyMotion(object, node)
  }

  private applyImageFilters(object: FabricObject, node: ImageNode): void {
    if (!(object instanceof FabricImage)) return
    const signature = JSON.stringify(node.filters ?? null)
    if (this.filterSignatures.get(node.id) === signature) return
    this.filterSignatures.set(node.id, signature)

    const values = node.filters
    const list: filters.BaseFilter<string>[] = []
    if (values?.brightness) list.push(new filters.Brightness({ brightness: values.brightness }))
    if (values?.contrast) list.push(new filters.Contrast({ contrast: values.contrast }))
    if (values?.saturation) list.push(new filters.Saturation({ saturation: values.saturation }))
    if (values?.blur) list.push(new filters.Blur({ blur: values.blur }))
    if (values?.grayscale) list.push(new filters.Grayscale())
    if (values?.sepia) list.push(new filters.Sepia())
    if (values?.temperature) {
      const t = values.temperature
      list.push(
        new filters.ColorMatrix({
          matrix: [
            1 + 0.28 * t, 0, 0, 0, 0,
            0, 1 + 0.06 * t, 0, 0, 0,
            0, 0, 1 - 0.32 * t, 0, 0,
            0, 0, 0, 1, 0,
          ],
        }),
      )
    }
    if (values?.sharpness) {
      const s = values.sharpness
      list.push(
        new filters.Convolute({
          matrix: [0, -s, 0, -s, 1 + 4 * s, -s, 0, -s, 0],
        }),
      )
    }

    object.filters = list
    object.applyFilters()
  }

  private applySvgObject(object: FabricObject, node: SvgNode): void {
    this.applyBase(object, node)
    object.set({
      flipX: node.flipX === true,
      flipY: node.flipY === true,
      shadow: makeShadow(node.shadow, this.scale),
    })
    object.dirty = true
    this.applyMotion(object, node)
  }

  private ensureSvg(node: SvgNode): void {
    if (this.loadingImages.has(node.id)) return
    const derived = svgDataUrl(node)

    const existing = this.objects.get(node.id)
    if (existing) {
      if (this.imageSources.get(node.id) === derived) return
      this.objects.delete(node.id)
      this.imageSources.delete(node.id)
      this.canvas.remove(existing)
    }

    this.loadingImages.add(node.id)
    FabricImage.fromURL(derived, { crossOrigin: 'anonymous' })
      .then((image) => {
        this.loadingImages.delete(node.id)
        if (this.disposed) return
        this.elementCache.set(node.id, image.getElement() as HTMLImageElement)
        const page = this.page
        if (!page) return
        const current = findNodeDeep(page.nodes, node.id)
        if (!current || current.type !== 'svg') return
        if (svgDataUrl(current) !== derived) {
          this.ensureSvg(current)
          return
        }
        if (!page.nodes.some((n) => n.id === node.id)) {
          const topGroup = page.nodes.find(
            (n) => n.type === 'group' && findNodeDeep([n], node.id),
          )
          if (topGroup && topGroup.type === 'group') {
            this.applying = true
            try {
              this.upsertGroup(topGroup)
            } finally {
              this.applying = false
            }
            this.canvas.requestRenderAll()
          }
          return
        }

        this.applying = true
        try {
          this.ids.set(image, node.id)
          this.objects.set(node.id, image)
          this.imageSources.set(node.id, derived)
          this.applySvgObject(image, current)
          this.canvas.add(image)
          const index = page.nodes.findIndex((n) => n.id === node.id)
          if (index >= 0) this.canvas.moveObjectTo(image, index)
        } finally {
          this.applying = false
        }
        this.canvas.requestRenderAll()
      })
      .catch(() => {
        this.loadingImages.delete(node.id)
      })
  }

  private ensureImage(node: ImageNode): void {
    if (this.loadingImages.has(node.id)) return

    const existing = this.objects.get(node.id)
    if (existing) {
      // Misma foto: no hay nada que cargar. Foto nueva (reemplazo): se saca la
      // anterior y se carga la nueva en su lugar.
      if (this.imageSources.get(node.id) === node.src) return
      this.objects.delete(node.id)
      this.imageSources.delete(node.id)
      this.filterSignatures.delete(node.id)
      this.canvas.remove(existing)
    }

    this.loadingImages.add(node.id)
    FabricImage.fromURL(node.src, { crossOrigin: 'anonymous' })
      .then((image) => {
        this.loadingImages.delete(node.id)
        if (this.disposed) return
        this.elementCache.set(node.id, image.getElement() as HTMLImageElement)
        const pageNow = this.page
        if (!pageNow) return
        const current = findNodeDeep(pageNow.nodes, node.id)
        if (!current || current.type !== 'image') return
        // La foto cambió mientras cargaba: se descarta esta y se pide la nueva.
        if (current.src !== node.src) {
          this.ensureImage(current)
          return
        }
        // Foto dentro de un grupo: se reconstruye el grupo ya con la imagen.
        if (!pageNow.nodes.some((n) => n.id === node.id)) {
          const topGroup = pageNow.nodes.find(
            (n) => n.type === 'group' && findNodeDeep([n], node.id),
          )
          if (topGroup && topGroup.type === 'group') {
            this.applying = true
            try {
              this.upsertGroup(topGroup)
            } finally {
              this.applying = false
            }
            this.canvas.requestRenderAll()
          }
          return
        }

        this.applying = true
        try {
          this.ids.set(image, node.id)
          this.objects.set(node.id, image)
          this.imageSources.set(node.id, node.src)
          this.applyImage(image, current)
          this.canvas.add(image)
          const page = this.page
          const index = page ? page.nodes.findIndex((n) => n.id === node.id) : -1
          if (index >= 0) this.canvas.moveObjectTo(image, index)
        } finally {
          this.applying = false
        }
        this.canvas.requestRenderAll()
      })
      .catch(() => {
        this.loadingImages.delete(node.id)
      })
  }

  private handleModified(target: FabricObject | undefined): void {
    if (this.applying || this.disposed || !target || !this.page) return
    // Mientras se reproduce una animación los elementos están desplazados:
    // un arrastre en ese momento guardaría una posición falsa.
    if (this.motionTime !== null) return

    // Al mover, escalar o rotar varios objetos a la vez, Fabric entrega una
    // selección activa. Hay que leer la posición absoluta de cada hijo y
    // guardarla como un comando por nodo.
    if (target instanceof ActiveSelection) {
      const changes: Array<{ id: string; patch: NodePatch }> = []
      for (const object of target.getObjects()) {
        const id = this.ids.get(object)
        if (!id) continue
        const node = this.page.nodes.find((candidate) => candidate.id === id)
        if (!node) continue
        const patch = diffNode(node, this.patchFromObject(node, object))
        if (Object.keys(patch).length > 0) changes.push({ id, patch })
      }

      if (changes.length === 0) return

      const ids = [...target.getObjects()]
        .map((object) => this.ids.get(object))
        .filter((id): id is string => Boolean(id))
      // Se sale del grupo antes de redibujar: los nodos se reubican solos y
      // después se restaura el recuadro de selección múltiple.
      this.applying = true
      this.canvas.discardActiveObject()
      this.applying = false
      this.pendingSelection = ids

      for (const change of changes) {
        this.handlers.onChange({
          type: 'updateNode',
          pageId: this.page!.id,
          nodeId: change.id,
          patch: change.patch,
        })
      }
      return
    }

    const id = this.ids.get(target)
    if (!id) return

    const node = this.page.nodes.find((candidate) => candidate.id === id)
    if (!node) return

    const candidate = this.patchFromObject(node, target)
    const patch = diffNode(node, candidate)
    if (Object.keys(patch).length === 0) return

    this.handlers.onChange({
      type: 'updateNode',
      pageId: this.page.id,
      nodeId: id,
      patch,
    })
  }

  private patchFromObject(node: SceneNode, object: FabricObject): NodePatch {
    const s = this.scale
    // `calcTransformMatrix` incluye la transformación del grupo (selección
    // múltiple). Se descompone para obtener centro, escala y rotación reales.
    const matrix = util.qrDecompose(object.calcTransformMatrix())

    // Los envoltorios (texto curvo y sombras múltiples) se ubican por su
    // centro: la caja visible no es la caja del nodo, ancho/alto se conservan.
    if ((node.type === 'text' && node.textCurve) || this.effectWrappers.has(object)) {
      return {
        x: round(matrix.translateX / s - node.width / 2),
        y: round(matrix.translateY / s - node.height / 2),
        width: node.width,
        height: node.height,
        rotation: round(node.rotation + matrix.angle),
        opacity: node.opacity,
      }
    }

    const width = Math.abs((object.width * matrix.scaleX) / s)
    const height = Math.abs((object.height * matrix.scaleY) / s)

    const patch: NodePatch = {
      x: round(matrix.translateX / s - width / 2),
      y: round(matrix.translateY / s - height / 2),
      width: round(width),
      height: round(height),
      rotation: round(matrix.angle),
      opacity: node.type === 'group' ? node.opacity : round(object.opacity),
    }

    if (node.type === 'path' && object instanceof Polyline) {
      if (Math.abs(matrix.scaleX - 1) > 0.001 || Math.abs(matrix.scaleY - 1) > 0.001) {
        patch.points = (object.get('points') as Array<{ x: number; y: number }>).map((point) => ({
          x: Math.round(point.x * matrix.scaleX * 10) / 10 / s,
          y: Math.round(point.y * matrix.scaleY * 10) / 10 / s,
        }))
      }
    }

    if (node.type === 'text' && object instanceof Textbox) {
      patch.text = object.text
      patch.fontSize = round(object.fontSize / s)
    }

    return patch
  }

  private emitSelection(): void {
    if (this.applying || this.disposed) return
    const ids = this.canvas
      .getActiveObjects()
      .map((object) => this.ids.get(object))
      .filter((id): id is string => Boolean(id))
    this.handlers.onSelection(ids)
  }
}

/**
 * Espera hasta el instante indicado (en milisegundos del reloj de la página).
 * Se despierta en cada cuadro de pantalla para ser preciso, pero también con
 * un temporizador de respaldo: en una pestaña que no se está redibujando,
 * el espera seguiría igual.
 */
async function sleepUntil(deadline: number): Promise<void> {
  for (;;) {
    const remaining = deadline - performance.now()
    if (remaining <= 2) return
    await new Promise<void>((resolve) => {
      let done = false
      const finish = () => {
        if (!done) {
          done = true
          resolve()
        }
      }
      requestAnimationFrame(finish)
      setTimeout(finish, remaining)
    })
  }
}

/** ¿Hay algún GIF/WebP animado en la página (incluidos hijos de grupos)? */
function hasAnimatedImage(nodes: SceneNode[]): boolean {
  for (const node of nodes) {
    if (node.type === 'group') {
      if (hasAnimatedImage(node.children)) return true
    } else if (node.type === 'image') {
      const src = node.src
      if (
        /\.gif($|[?#])/i.test(src) ||
        src.startsWith('data:image/gif') ||
        src.includes('#genag-anim')
      ) {
        return true
      }
    }
  }
  return false
}

/** Busca un nodo en la página, bajando a los hijos de los grupos. */
function findNodeDeep(nodes: SceneNode[], id: string): SceneNode | undefined {  for (const node of nodes) {
    if (node.id === id) return node
    if (node.type === 'group') {
      const found = findNodeDeep(node.children, id)
      if (found) return found
    }
  }
  return undefined
}

/** Devuelve solo las claves del patch que realmente cambian respecto del nodo. */function diffNode(node: SceneNode, patch: NodePatch): NodePatch {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    const previous = (node as unknown as Record<string, unknown>)[key]
    if (typeof value === 'number' && typeof previous === 'number') {
      if (Math.abs(value - previous) > 0.01) result[key] = value
      continue
    }
    if (value !== previous) result[key] = value
  }
  return result as NodePatch
}
