import type {
  DesignDocument,
  DiamondNode,
  EllipseNode,
  GroupNode,
  HeartNode,
  ImageNode,
  Page,
  RectNode,
  SceneNode,
  StarNode,
  SvgNode,
  ChartNode,
  TableNode,
  TextNode,
  TriangleNode,
} from './schema'

export const FONTS = [
  { label: 'Montserrat', value: 'Montserrat, system-ui, sans-serif' },
  { label: 'Anton', value: 'Anton, Impact, sans-serif' },
  { label: 'Bebas Neue', value: "'Bebas Neue', Impact, sans-serif" },
  { label: 'Sistema', value: 'system-ui, sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Trebuchet', value: '"Trebuchet MS", sans-serif' },
  { label: 'Impact', value: 'Impact, "Arial Black", sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times', value: '"Times New Roman", Times, serif' },
  { label: 'Courier', value: '"Courier New", monospace' },
] as const

export const PALETTE = [
  '#111827',
  '#ffffff',
  '#7c5cff',
  '#22d3ee',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#ec4899',
  '#64748b',
] as const

function randomToken(): string {
  // crypto.randomUUID() solo existe en contexto seguro (HTTPS o localhost).
  // Al abrir la app por la red local (http://192.168.x.x) no está disponible,
  // así que caemos a getRandomValues y, como último recurso, a Math.random.
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '')
  }
  const bytes = new Uint8Array(8)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function createId(prefix = 'n'): string {
  return `${prefix}_${randomToken().slice(0, 8)}`
}

export function createPage(preset: { width: number; height: number }): Page {
  return {
    id: createId('p'),
    width: preset.width,
    height: preset.height,
    background: '#ffffff',
    nodes: [],
  }
}

export function createDocument(
  name: string,
  preset: { width: number; height: number },
): DesignDocument {
  return {
    version: 1,
    id: createId('d'),
    name,
    pages: [createPage(preset)],
  }
}

export function createTextNode(page: Page, text = 'Tu texto acá'): TextNode {
  const fontSize = Math.max(16, Math.round(page.width * 0.055))
  const width = Math.round(page.width * 0.7)

  return {
    id: createId('t'),
    type: 'text',
    x: Math.round((page.width - width) / 2),
    y: Math.round(page.height * 0.4),
    width,
    height: Math.round(fontSize * 1.4 * 2),
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    text,
    fontSize,
    fontFamily: FONTS[0].value,
    fontStyle: 'normal',
    fontWeight: 700,
    textAlign: 'center',
    lineHeight: 1.2,
    fill: '#111827',
    stroke: '#111827',
    strokeWidth: 0,
    shadow: null,
  }
}

export function createRectNode(page: Page): RectNode {
  const size = Math.round(Math.min(page.width, page.height) * 0.3)

  return {
    id: createId('r'),
    type: 'rect',
    x: Math.round((page.width - size) / 2),
    y: Math.round((page.height - size) / 2),
    width: size,
    height: size,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    fill: '#7c5cff',
    stroke: '#111827',
    strokeWidth: 0,
    radius: Math.round(size * 0.08),
  }
}

export function createEllipseNode(page: Page): EllipseNode {
  const size = Math.round(Math.min(page.width, page.height) * 0.3)

  return {
    id: createId('e'),
    type: 'ellipse',
    x: Math.round((page.width - size) / 2),
    y: Math.round((page.height - size) / 2),
    width: size,
    height: size,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    fill: '#22d3ee',
    stroke: '#111827',
    strokeWidth: 0,
    radius: 0,
  }
}

/** Tabla editable básica: encabezado + filas de ejemplo. */
export function createTableNode(page: Page): TableNode {
  const width = Math.round(page.width * 0.7)
  const height = Math.round(page.height * 0.4)
  const cols = 3
  const rows = 4
  const cells: string[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push(r === 0 ? `Columna ${c + 1}` : `Dato ${r},${c + 1}`)
    }
  }
  return {
    id: createId('t'),
    type: 'table',
    x: Math.round((page.width - width) / 2),
    y: Math.round((page.height - height) / 2),
    width,
    height,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    rows,
    cols,
    cells,
    headerFill: '#241d2e',
    cellFill: '#ffffff',
    textColor: '#241d2e',
    fontSize: 28,
    shadow: null,
  }
}

/** Gráfico de barras de ejemplo, listo para editar los datos. */
export function createChartNode(page: Page): ChartNode {
  const width = Math.round(page.width * 0.7)
  const height = Math.round(page.height * 0.45)
  return {
    id: createId('c'),
    type: 'chart',
    x: Math.round((page.width - width) / 2),
    y: Math.round((page.height - height) / 2),
    width,
    height,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    labels: ['Ene', 'Feb', 'Mar', 'Abr'],
    values: [40, 75, 55, 90],
    barColor: '#7c5cff',
    textColor: '#241d2e',
    fontSize: 26,
    shadow: null,
  }
}

export function createStarNode(page: Page): StarNode {
  const size = Math.round(Math.min(page.width, page.height) * 0.3)

  return {
    id: createId('s'),
    type: 'star',
    x: Math.round((page.width - size) / 2),
    y: Math.round((page.height - size) / 2),
    width: size,
    height: size,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    fill: '#f59e0b',
    stroke: '#111827',
    strokeWidth: 0,
    radius: 0,
  }
}

export function createTriangleNode(page: Page): TriangleNode {
  const size = Math.round(Math.min(page.width, page.height) * 0.3)

  return {
    id: createId('g'),
    type: 'triangle',
    x: Math.round((page.width - size) / 2),
    y: Math.round((page.height - size) / 2),
    width: size,
    height: size,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    fill: '#7c5cff',
    stroke: '#111827',
    strokeWidth: 0,
    radius: 0,
  }
}

export function createHeartNode(page: Page): HeartNode {
  const size = Math.round(Math.min(page.width, page.height) * 0.3)

  return {
    id: createId('h'),
    type: 'heart',
    x: Math.round((page.width - size) / 2),
    y: Math.round((page.height - size) / 2),
    width: size,
    height: size,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    fill: '#f43f5e',
    stroke: '#111827',
    strokeWidth: 0,
    radius: 0,
  }
}

export function createDiamondNode(page: Page): DiamondNode {
  const size = Math.round(Math.min(page.width, page.height) * 0.3)

  return {
    id: createId('d'),
    type: 'diamond',
    x: Math.round((page.width - size) / 2),
    y: Math.round((page.height - size) / 2),
    width: size,
    height: size,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    fill: '#22d3ee',
    stroke: '#111827',
    strokeWidth: 0,
    radius: 0,
  }
}

/** Crea un adorno SVG centrado, ocupando hasta el 35 % de la página. */
export function createSvgNode(
  page: Page,
  src: string,
  naturalWidth: number,
  naturalHeight: number,
): SvgNode {
  const scale = Math.min(
    (page.width * 0.35) / Math.max(1, naturalWidth),
    (page.height * 0.35) / Math.max(1, naturalHeight),
    1,
  )
  const width = Math.max(1, Math.round(naturalWidth * scale))
  const height = Math.max(1, Math.round(naturalHeight * scale))
  // Sin width/height algunos navegadores le dan tamaño 0 al dibujarlo.
  const text = /width\s*=/i.test(src)
    ? src
    : src.replace(/<svg([^>]*)>/i, `<svg$1 width="${naturalWidth}" height="${naturalHeight}">`)

  return {
    id: createId('v'),
    type: 'svg',
    x: Math.round((page.width - width) / 2),
    y: Math.round((page.height - height) / 2),
    width,
    height,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    src: text,
    naturalWidth,
    naturalHeight,
    shadow: null,
  }
}

/** Escala la imagen para que entre en el 70 % de la página, centrada. */
export function createImageNode(
  page: Page,
  src: string,
  naturalWidth: number,
  naturalHeight: number,
): ImageNode {
  const maxW = page.width * 0.7
  const maxH = page.height * 0.7
  const scale = Math.min(maxW / naturalWidth, maxH / naturalHeight)
  const width = Math.round(naturalWidth * scale)
  const height = Math.round(naturalHeight * scale)

  return {
    id: createId('i'),
    type: 'image',
    x: Math.round((page.width - width) / 2),
    y: Math.round((page.height - height) / 2),
    width,
    height,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    src,
    naturalWidth,
    naturalHeight,
  }
}

/** Copia un nodo desplazado, con id nuevo. Los grupos clonan a sus hijos. */
export function cloneNode(node: SceneNode, offset = 24): SceneNode {
  if (node.type === 'group') {
    const group: GroupNode = {
      ...node,
      id: createId('g'),
      x: node.x + offset,
      y: node.y + offset,
      children: node.children.map((child) => cloneNode(child, offset)),
    }
    return group
  }
  return {
    ...node,
    id: createId(node.type.slice(0, 1)),
    x: node.x + offset,
    y: node.y + offset,
  }
}

export function nodeLabel(node: SceneNode): string {
  switch (node.type) {
    case 'text':
      return node.text.trim().slice(0, 28) || 'Texto'
    case 'rect':
      return 'Rectángulo'
    case 'ellipse':
      return 'Elipse'
    case 'star':
      return 'Estrella'
    case 'triangle':
      return 'Triángulo'
    case 'heart':
      return 'Corazón'
    case 'diamond':
      return 'Rombo'
    case 'group':
      return 'Grupo'
    case 'svg':
      return 'SVG'
    case 'image':
      return node.mediaType === 'video' ? 'Clip de video' : 'Imagen'
    case 'path':
      return 'Trazo'
    case 'table':
      return 'Tabla'
    case 'chart':
      return 'Gráfico'
  }
}
