import type { DesignDocument, Page, SceneNode } from './document/schema'
import type { Preview } from './preview'
import { parseDocument } from './document/schema'
import { createEllipseNode, createId, createImageNode, createRectNode, createStarNode, createTextNode } from './document/factory'
import { sceneToDocument, type BibliotecaScene, type BibliotecaTextStyle } from './biblioteca'
import aniversarioJson from './templates-json/aniversario.json'
import bibliotecaJson from './templates-json/biblioteca.json'
import colaboracionJson from './templates-json/colaboracion.json'
import cumpleJson from './templates-json/cumple.json'
import aniversarioNativoPreview from './templates-json/nativo-previews/01-aniversario.preview.json'
import alianzaNativoPreview from './templates-json/nativo-previews/02-alianza.preview.json'
import eventoNativoPreview from './templates-json/nativo-previews/03-evento.preview.json'
import collageNativoPreview from './templates-json/nativo-previews/04-collage.preview.json'
import cumpleNativoPreview from './templates-json/nativo-previews/05-cumple.preview.json'
import miembroNativoPreview from './templates-json/nativo-previews/06-miembro.preview.json'
import servidorNativoPreview from './templates-json/nativo-previews/07-servidor.preview.json'
import torneoNativoPreview from './templates-json/nativo-previews/08-torneo.preview.json'
import tarjetaNativoPreview from './templates-json/nativo-previews/09-tarjeta.preview.json'
import bannerNativoPreview from './templates-json/nativo-previews/10-banner.preview.json'
import collagesIndex from './templates-json/collages/index.json'

const COLLAGE_PREVIEWS = import.meta.glob('./templates-json/collages/*.preview.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>

const TRANSPARENT_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII='

type CollageSlot = { x: number; y: number; w: number; h: number }
type CollageEntry = {
  slug: string
  name: string
  width: number
  height: number
  slots: CollageSlot[]
}

export type TemplateCategory =
  | 'Promos'
  | 'Gastronomía'
  | 'Eventos'
  | 'Invitaciones'
  | 'Tarjetas'
  | 'Historias'
  | 'Reels'
  | 'Tarjetas personales'
  | 'Currículums'
  | 'Flyers'
  | 'Logotipos'
  | 'Menús'
  | 'Catálogos'
  | 'Listas de precios'
  | 'Diplomas'
  | 'Presentaciones'
  | 'Calendarios'
  | 'Etiquetas'
  | 'YouTube'
  | 'Infografías'
  | 'Portadas'
  | 'Agradecimiento'
  | 'Ropa y estampados'

export type Template = {
  id: string
  name: string
  description: string
  category: TemplateCategory
  presetId: string
  /** Arranca con una paleta propia para que el estilo se note desde el inicio. */
  swatches: string[]
  /** Miniatura lista, para plantillas pesadas que se cargan al abrir. */
  preview?: Preview
  build: () => DesignDocument | Promise<DesignDocument>
}

/** Plantilla que viene de un JSON listo (capas con foto, marco, texto y adornos). */
function templateFromJson(
  base: Omit<Template, 'build' | 'swatches'> & { swatches: string[] },
  json: unknown,
): Template {
  return { ...base, build: () => parseDocument(json) }
}

const GENAG_ASSETS = import.meta.glob('../assets/genag/**/*.{png,jpg,svg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

function genagAsset(rel: string): string {
  const key = Object.keys(GENAG_ASSETS).find((item) => item.endsWith(`/${rel}`))
  return key ? GENAG_ASSETS[key]! : rel
}

const bibliotecaManifest = bibliotecaJson as unknown as {
  templates: BibliotecaScene[]
  textStyles: Record<string, BibliotecaTextStyle>
}

function bibliotecaCategory(category?: string): TemplateCategory {
  switch (category) {
    case 'Cumpleaños':
      return 'Invitaciones'
    case 'Presentación':
    case 'Tarjetas':
      return 'Tarjetas'
    case 'Portadas':
      return 'Promos'
    default:
      return 'Eventos'
  }
}

/** Las 10 escenas de la biblioteca Genag, listas en la galería. */
const BIBLIOTECA_TEMPLATES: Template[] = bibliotecaManifest.templates.map((scene) => ({
  id: `bib-${scene.id}`,
  name: scene.title,
  description: 'Plantilla gamer de la Biblioteca Genag.',
  category: bibliotecaCategory(scene.category),
  presetId: 'ig-post',
  swatches: [],
  build: () => sceneToDocument(scene, genagAsset, bibliotecaManifest.textStyles),
}))

/**
 * Plantilla pesada que vive como archivo público: la miniatura viene lista y
 * el documento completo se baja recién al abrirla.
 */
function templateFromUrl(
  base: Omit<Template, 'build' | 'preview' | 'swatches'> & { swatches: string[] },
  url: string,
  preview: Preview,
): Template {
  return {
    ...base,
    preview,
    build: async () => {
      const response = await fetch(url)
      if (!response.ok) throw new Error(`No se pudo cargar la plantilla (${response.status})`)
      return parseDocument(await response.json())
    },
  }
}

const nativo = (
  id: string,
  name: string,
  category: TemplateCategory,
  file: string,
  preview: Preview,
): Template =>
  templateFromUrl(
    {
      id,
      name,
      description: 'Edición nativa Genag lista para cambiar fotos y textos.',
      category,
      presetId: 'ig-post',
      swatches: [],
    },
    `${import.meta.env.BASE_URL}templates/nativo/${file}`,
    preview,
  )

const NATIVO_TEMPLATES: Template[] = [
  nativo('nat-aniversario', 'Aniversario • Imperio de fuego', 'Eventos', '01-aniversario.estudio.json', aniversarioNativoPreview as unknown as Preview),
  nativo('nat-alianza', 'Colaboración • Reino de amatista', 'Eventos', '02-alianza.estudio.json', alianzaNativoPreview as unknown as Preview),
  nativo('nat-evento', 'Evento • Distrito neón', 'Eventos', '03-evento.estudio.json', eventoNativoPreview as unknown as Preview),
  nativo('nat-collage', 'Collage • Diario de aventuras', 'Eventos', '04-collage.estudio.json', collageNativoPreview as unknown as Preview),
  nativo('nat-cumple', 'Cumpleaños • Cielo de sakura', 'Invitaciones', '05-cumple.estudio.json', cumpleNativoPreview as unknown as Preview),
  nativo('nat-miembro', 'Presentación • Guardián del reino', 'Tarjetas', '06-miembro.estudio.json', miembroNativoPreview as unknown as Preview),
  nativo('nat-servidor', 'Servidor • Islas flotantes', 'Eventos', '07-servidor.estudio.json', servidorNativoPreview as unknown as Preview),
  nativo('nat-torneo', 'Torneo • Arena de campeones', 'Eventos', '08-torneo.estudio.json', torneoNativoPreview as unknown as Preview),
  nativo('nat-tarjeta', 'Tarjeta • Identidad digital', 'Tarjetas', '09-tarjeta.estudio.json', tarjetaNativoPreview as unknown as Preview),
  nativo('nat-banner', 'Banner • Comunidad legendaria', 'Promos', '10-banner.estudio.json', bannerNativoPreview as unknown as Preview),
]

const cumpleCollage = templateFromJson(
  {
    id: 'cumple-collage',
    name: 'Cumpleaños collage',
    description: 'Collage de fotos con marcos listos para cambiar.',
    category: 'Eventos',
    presetId: 'ig-post',
    swatches: ['#2a0b30', '#8a2a6e', '#ffffff'],
  },
  cumpleJson,
)

const aniversarioClan = templateFromJson(
  {
    id: 'aniversario-clan',
    name: 'Aniversario de clan',
    description: 'Foto circular con estrellas doradas para celebrar al clan.',
    category: 'Eventos',
    presetId: 'ig-post',
    swatches: ['#200305', '#6b0b10', '#f2c35b'],
  },
  aniversarioJson,
)

const colaboracionClan = templateFromJson(
  {
    id: 'colaboracion-clan',
    name: 'Colaboración',
    description: 'Dos fotos circulares para anunciar una colaboración entre clanes.',
    category: 'Eventos',
    presetId: 'ig-post',
    swatches: ['#14041f', '#5a0b14', '#ff3b30'],
  },
  colaboracionJson,
)

/**
 * Collage realista: el arte viene con huecos transparentes y las fotos van
 * debajo, visibles con la forma de cada marco.
 */
/** Traza el contorno de una máscara (blanco = hueco) siguiendo el borde. */
function traceBoundary(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
): Array<[number, number]> {
  const fg = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && (mask[y * width + x] ?? 0) > 128
  let startX = -1
  let startY = -1
  outer: for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (fg(x, y)) {
        startX = x
        startY = y
        break outer
      }
    }
  }
  if (startX < 0) return []
  const dirs = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ] as const
  const contour: Array<[number, number]> = []
  let x = startX
  let y = startY
  let back = 4
  for (let guard = 0; guard < width * height * 4; guard++) {
    contour.push([x, y])
    let advanced = false
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8
      const nx = x + dirs[d]![0]
      const ny = y + dirs[d]![1]
      if (fg(nx, ny)) {
        back = (d + 4) % 8
        x = nx
        y = ny
        advanced = true
        break
      }
    }
    if (!advanced) break
    if (x === startX && y === startY) break
  }
  return contour
}

/** Baja una máscara PNG a un path SVG del contorno del hueco. */
async function maskContourPath(maskUrl: string): Promise<string | undefined> {
  try {
    const image = new Image()
    image.src = maskUrl
    await image.decode()
    const width = image.naturalWidth
    const height = image.naturalHeight
    if (!width || !height) return undefined
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return undefined
    context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, width, height).data
    const luminance = new Uint8ClampedArray(width * height)
    for (let i = 0; i < width * height; i++) luminance[i] = data[i * 4] ?? 0
    const contour = traceBoundary(luminance, width, height)
    if (contour.length < 24) return undefined
    const step = Math.max(1, Math.floor(contour.length / 240))
    const points = contour.filter((_, index) => index % step === 0)
    return (
      'M' +
      points.map(([px, py]) => `${Math.round(px)} ${Math.round(py)}`).join(' L') +
      ' Z'
    )
  } catch {
    return undefined
  }
}

function collageTemplate(entry: CollageEntry): Template {
  const previewKey = Object.keys(COLLAGE_PREVIEWS).find((key) =>
    key.endsWith(`/${entry.slug}.preview.json`),
  )
  return {
    id: `col-${entry.slug}`,
    name: `Collage • ${entry.name}`,
    description: 'Fotos y marco decorativo seleccionables para mover y ajustar en el editor.',
    category: entry.height > entry.width ? 'Historias' : 'Eventos',
    presetId: 'ig-post',
    swatches: ['#241d2e'],
    preview: previewKey ? (COLLAGE_PREVIEWS[previewKey] as Preview) : undefined,
    build: async () => {
      const base = `${import.meta.env.BASE_URL}templates/collages/${entry.slug}`
      const page = {
        id: createId('p'),
        width: entry.width,
        height: entry.height,
        background: '#241d2e',
        nodes: [],
      } as unknown as Page
      let maskPaths: string[] = []
      try {
        const meta = (await (await fetch(`${base}/collage.json`)).json()) as {
          slots?: Array<{ mask?: string }>
        }
        maskPaths = (meta.slots ?? []).map((slot) => slot.mask ?? '')
      } catch {
        maskPaths = []
      }
      const clips = await Promise.all(
        entry.slots.map(async (_slot, index) => {
          const rel = maskPaths[index]
          return rel ? maskContourPath(`${base}/${rel}`) : undefined
        }),
      )
      const slots = entry.slots.map((slot, index) => {
        const node = createImageNode(page, TRANSPARENT_PNG, slot.w, slot.h)
        node.x = slot.x
        node.y = slot.y
        node.width = slot.w
        node.height = slot.h
        const clip = clips[index]
        if (clip) node.clipPathData = clip
        return node
      })
      const artwork = createImageNode(page, `${base}/artwork.png`, entry.width, entry.height)
      artwork.x = 0
      artwork.y = 0
      artwork.width = entry.width
      artwork.height = entry.height
      // El marco se mantiene como una capa independiente y ahora puede transformarse.
      artwork.locked = false
      return parseDocument({
        id: createId('d'),
        name: `Collage ${entry.name}`,
        pages: [{ ...page, nodes: [...slots, artwork] }],
      })
    },
  }
}

const COLLAGE_TEMPLATES: Template[] = (collagesIndex as CollageEntry[]).map(collageTemplate)

/* ------------------------------------------------------------------ */
/* Plantillas por categoría: diseños editables con assets de los packs. */
/* ------------------------------------------------------------------ */

const FONDOS = {
  cyber: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
  fuego: 'packs/fondos/gamer-fondos/01_Fuego_y_lava/001_Fuego_y_lava_01.jpg',
  galaxias: 'packs/fondos/gamer-fondos/10_Galaxias/091_Galaxias_01.jpg',
  graffiti: 'packs/fondos/gamer-fondos/06_Graffiti/051_Graffiti_01.jpg',
  esports: 'packs/fondos/gamer-fondos/05_Esports_oro/041_Esports_oro_01.jpg',
  geometricos: 'packs/fondos/fondos-100/01_Geometricos/001_original.jpg',
  marmol: 'packs/fondos/fondos-100/04_Marmol_y_minerales/031_original.jpg',
  lujo: 'packs/fondos/fondos-100/08_Lujo_y_metal/071_original.jpg',
  coquette: 'packs/fondos/coquette-estampados/Originales_aprobados/001_fondo_kawaii_de_lazos_y_corazones_pastel.jpg',
  acuarelas: 'packs/fondos/fondos-delicados/04_acuarelas/031_acuarelas.jpg',
  botanicos: 'packs/fondos/fondos-delicados/02_botanicos/011_botanicos.jpg',
  florales: 'packs/fondos/fondos-delicados/10_florales/091_florales.jpg',
  corazones: 'packs/fondos/fondos-delicados/07_corazones/061_corazones.jpg',
  papel: 'packs/fondos/fondos-delicados/06_papel_vintage/051_papel_vintage.jpg',
} as const

const ELEMENTOS = {
  mando: 'packs/elementos/gamer-elementos/01_mandos_y_joysticks/001_mando_dual.png',
  soldador: 'packs/elementos/profesiones/01_ilustraciones_tecnicas/01_soldador_en_banco.png',
  peluquera: 'packs/elementos/profesiones/03_siluetas_negras/46_peluquera.png',
  comida1: 'packs/elementos/gastronomia/png/gastronomia_001.png',
  comida2: 'packs/elementos/gastronomia/png/gastronomia_002.png',
  comida3: 'packs/elementos/gastronomia/png/gastronomia_003.png',
  comida4: 'packs/elementos/gastronomia/png/gastronomia_004.png',
} as const

function tplPage(width: number, height: number, background = '#ffffff'): Page {
  return { id: createId('p'), width, height, background, nodes: [] } as unknown as Page
}

function tplImg(
  page: Page,
  src: string,
  x: number,
  y: number,
  w: number,
  h: number,
  opts?: { locked?: boolean; frameShape?: 'circle' | 'rect' },
): SceneNode {
  const node = createImageNode(page, src, w, h)
  node.x = x
  node.y = y
  node.width = w
  node.height = h
  if (opts?.locked) node.locked = true
  if (opts?.frameShape) node.frameShape = opts.frameShape
  return node
}

function tplBg(page: Page, path: string): SceneNode {
  return tplImg(page, `${import.meta.env.BASE_URL}${path}`, 0, 0, page.width, page.height, {
    locked: true,
  })
}

function tplFoto(page: Page, x: number, y: number, w: number, h: number, circle = false): SceneNode {
  return tplImg(page, TRANSPARENT_PNG, x, y, w, h, {
    frameShape: circle ? 'circle' : 'rect',
  })
}

function tplTxt(
  page: Page,
  text: string,
  x: number,
  y: number,
  w: number,
  size: number,
  color: string,
  opts?: {
    weight?: 400 | 700
    align?: 'left' | 'center' | 'right'
    font?: string
    italic?: boolean
    height?: number
  },
): SceneNode {
  const node = createTextNode(page, text)
  node.x = x
  node.y = y
  node.width = w
  node.height = opts?.height ?? Math.round(size * 1.5)
  node.fontSize = size
  node.fill = color
  node.stroke = color
  node.strokeWidth = 0
  node.fontWeight = opts?.weight ?? 400
  node.textAlign = opts?.align ?? 'left'
  node.fontFamily = opts?.font ?? 'Montserrat'
  node.fontStyle = opts?.italic ? 'italic' : 'normal'
  return node
}

function tplRect(
  page: Page,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  radius = 0,
): SceneNode {
  const node = createRectNode(page)
  node.x = x
  node.y = y
  node.width = w
  node.height = h
  node.fill = fill
  node.radius = radius
  node.strokeWidth = 0
  return node
}

function tplBorderRect(
  page: Page,
  x: number,
  y: number,
  w: number,
  h: number,
  stroke: string,
  strokeWidth: number,
  radius = 0,
): SceneNode {
  const node = tplRect(page, x, y, w, h, '#00000000', radius) as Extract<SceneNode, { type: 'rect' }>
  node.fill = '#00000000'
  node.stroke = stroke
  node.strokeWidth = strokeWidth
  return node
}

function tplEllipse(
  page: Page,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  strokeColor?: string,
  strokeWidth = 0,
): SceneNode {
  const node = createEllipseNode(page)
  node.x = x
  node.y = y
  node.width = w
  node.height = h
  node.fill = fill
  if (strokeColor) node.stroke = strokeColor
  node.strokeWidth = strokeWidth
  return node
}

function tplStar(page: Page, x: number, y: number, size: number, fill: string): SceneNode {
  const node = createStarNode(page)
  node.x = x
  node.y = y
  node.width = size
  node.height = size
  node.fill = fill
  node.strokeWidth = 0
  return node
}

function categoryTemplate(
  id: string,
  name: string,
  description: string,
  category: TemplateCategory,
  width: number,
  height: number,
  background: string,
  buildNodes: (page: Page) => SceneNode[],
): Template {
  return {
    id,
    name,
    description,
    category,
    presetId: 'ig-post',
    swatches: [background],
    build: () => {
      const page = tplPage(width, height, background)
      return parseDocument({
        id: createId('d'),
        name,
        pages: [{ ...page, nodes: buildNodes(page) }],
      })
    },
  }
}

const CATEGORY_TEMPLATES: Template[] = [
  categoryTemplate('tarjeta-gamer', 'Tarjeta gamer', 'Fondo cyberpunk, avatar circular y datos de contacto.', 'Tarjetas personales', 1080, 640, '#14101f', (page) => [
    tplBg(page, FONDOS.cyber),
    tplFoto(page, 70, 170, 300, 300, true),
    tplTxt(page, 'TU NOMBRE', 420, 150, 600, 72, '#ffffff', { font: 'Anton', weight: 700 }),
    tplTxt(page, 'TU PROFESIÓN O ROL', 424, 245, 600, 34, '#7ef29d', { font: "'Bebas Neue'" }),
    tplTxt(page, 'WhatsApp 11 5555 5555', 424, 340, 600, 30, '#e8e8f5'),
    tplTxt(page, 'instagram.com/tuusuario', 424, 395, 600, 30, '#e8e8f5'),
    tplTxt(page, 'Buenos Aires, Argentina', 424, 450, 600, 30, '#b9b7d6'),
  ]),
  categoryTemplate('tarjeta-clasica', 'Tarjeta clásica', 'Fondo delicado con tarjeta blanca y datos centrados.', 'Tarjetas personales', 1080, 640, '#fdf6f8', (page) => [
    tplBg(page, FONDOS.coquette),
    tplRect(page, 140, 110, 800, 420, '#ffffff', 24),
    tplTxt(page, 'Tu Nombre', 190, 190, 700, 64, '#40263d', { weight: 700, align: 'center' }),
    tplTxt(page, 'Profesión o emprendimiento', 190, 285, 700, 30, '#a06a8b', { align: 'center' }),
    tplTxt(page, 'wpp 11 5555 5555 · @tuusuario', 190, 390, 700, 28, '#6b4a63', { align: 'center' }),
  ]),
  categoryTemplate('cv-moderno', 'Currículum moderno', 'Banda lateral oscura, foto y secciones prolijas.', 'Currículums', 1240, 1754, '#ffffff', (page) => [
    tplRect(page, 0, 0, 430, 1754, '#241d2e'),
    tplFoto(page, 95, 130, 240, 240, true),
    tplTxt(page, 'TU NOMBRE', 45, 420, 340, 44, '#ffffff', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Tu puesto', 45, 490, 340, 28, '#c6ff00', { align: 'center' }),
    tplTxt(page, 'mail@ejemplo.com', 45, 620, 340, 24, '#d8d3e8', { align: 'center' }),
    tplTxt(page, '11 5555 5555', 45, 665, 340, 24, '#d8d3e8', { align: 'center' }),
    tplTxt(page, 'EXPERIENCIA', 500, 140, 680, 36, '#241d2e', { font: 'Anton' }),
    tplTxt(page, 'Puesto — Empresa (2020 a 2024)', 500, 200, 680, 28, '#3c3650', { weight: 700 }),
    tplTxt(page, 'Qué hacías y qué lograste, en una o dos líneas cortas y claras.', 500, 245, 680, 25, '#6d6784', { height: 90 }),
    tplTxt(page, 'Puesto — Empresa (2018 a 2020)', 500, 360, 680, 28, '#3c3650', { weight: 700 }),
    tplTxt(page, 'Qué hacías y qué lograste, en una o dos líneas cortas y claras.', 500, 405, 680, 25, '#6d6784', { height: 90 }),
    tplTxt(page, 'ESTUDIOS', 500, 560, 680, 36, '#241d2e', { font: 'Anton' }),
    tplTxt(page, 'Carrera o curso — Institución (año)', 500, 620, 680, 28, '#3c3650', { weight: 700 }),
    tplTxt(page, 'Habilidades: computación, atención al público, herramientas.', 500, 720, 680, 25, '#6d6784', { height: 90 }),
  ]),
  categoryTemplate('cv-creativo', 'Currículum creativo', 'Fondo geométrico con tarjeta central y título grande.', 'Currículums', 1240, 1754, '#f4f1fa', (page) => [
    tplBg(page, FONDOS.geometricos),
    tplRect(page, 90, 90, 1060, 1574, '#ffffff', 28),
    tplTxt(page, 'TU NOMBRE', 140, 150, 960, 84, '#241d2e', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Diseñador/a · Creativo/a', 140, 260, 960, 34, '#7c5cff', { align: 'center' }),
    tplTxt(page, 'SOBRE MÍ', 170, 400, 900, 34, '#241d2e', { font: 'Anton' }),
    tplTxt(page, 'Un resumen corto de quién sos y qué sabés hacer bien.', 170, 455, 900, 27, '#55506e', { height: 90 }),
    tplTxt(page, 'EXPERIENCIA', 170, 600, 900, 34, '#241d2e', { font: 'Anton' }),
    tplTxt(page, 'Puesto — Empresa (2021 a hoy)', 170, 655, 900, 28, '#3c3650', { weight: 700 }),
    tplTxt(page, 'Logros concretos, con números si podés.', 170, 700, 900, 26, '#6d6784', { height: 80 }),
    tplTxt(page, 'CONTACTO', 170, 860, 900, 34, '#241d2e', { font: 'Anton' }),
    tplTxt(page, 'mail@ejemplo.com · 11 5555 5555 · @tuusuario', 170, 915, 900, 27, '#55506e'),
  ]),
  categoryTemplate('flyer-evento-gamer', 'Flyer gran evento', 'Fondo de fuego y título explosivo para torneos y shows.', 'Flyers', 1080, 1350, '#1c0505', (page) => [
    tplBg(page, FONDOS.fuego),
    tplTxt(page, '¡GRAN EVENTO!', 90, 240, 900, 118, '#ffd23f', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'TORNEO ABIERTO · PREMIOS', 90, 420, 900, 44, '#ffffff', { font: "'Bebas Neue'", align: 'center' }),
    tplRect(page, 290, 560, 500, 84, '#ffd23f', 42),
    tplTxt(page, 'SÁBADO 20 HS', 290, 582, 500, 40, '#1c0505', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Inscribite en el link de la bio', 90, 720, 900, 32, '#ffe9c9', { align: 'center' }),
  ]),
  categoryTemplate('flyer-feria', 'Flyer feria', 'Acuarelas suaves para ferias y emprendimientos.', 'Flyers', 1080, 1350, '#fdf8f2', (page) => [
    tplBg(page, FONDOS.acuarelas),
    tplTxt(page, 'FERIA DE', 90, 200, 900, 52, '#8a5a6d', { font: "'Bebas Neue'", align: 'center' }),
    tplTxt(page, 'EMPRENDEDORES', 90, 270, 900, 96, '#40263d', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Artesanías · Comida · Música en vivo', 90, 430, 900, 32, '#6d4a5a', { align: 'center' }),
    tplRect(page, 300, 540, 480, 78, '#40263d', 39),
    tplTxt(page, 'DOMINGO 15 HS', 300, 560, 480, 36, '#ffffff', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Plaza Central · Entrada libre', 90, 680, 900, 30, '#6d4a5a', { align: 'center' }),
  ]),
  categoryTemplate('logo-monograma', 'Logo monograma', 'Letra dentro de un círculo, marca limpia.', 'Logotipos', 1080, 1080, '#14101c', (page) => [
    tplEllipse(page, 340, 200, 400, 400, '#14101c', '#a855f7', 10),
    tplTxt(page, 'G', 340, 300, 400, 220, '#ffffff', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'TU MARCA', 190, 660, 700, 64, '#ffffff', { font: "'Bebas Neue'", align: 'center' }),
    tplTxt(page, 'E S L O G A N', 190, 750, 700, 28, '#b9a8d8', { align: 'center' }),
  ]),
  categoryTemplate('logo-gaming', 'Logo gaming', 'Mando gamer sobre galaxia con nombre de clan.', 'Logotipos', 1080, 1080, '#0b0b14', (page) => [
    tplBg(page, FONDOS.galaxias),
    tplImg(page, `${import.meta.env.BASE_URL}${ELEMENTOS.mando}`, 300, 180, 480, 480),
    tplTxt(page, 'TU CLAN', 140, 700, 800, 92, '#ffffff', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'DESDE 2024', 190, 820, 700, 30, '#7ef29d', { align: 'center' }),
  ]),
  categoryTemplate('invitacion-boda', 'Invitación de boda', 'Flores delicadas, marco dorado y datos del evento.', 'Invitaciones', 1080, 1350, '#fbf7f0', (page) => [
    tplBg(page, FONDOS.florales),
    tplBorderRect(page, 60, 60, 960, 1230, '#a9825a', 3, 8),
    tplTxt(page, 'Nos casamos', 140, 300, 800, 72, '#6d4a2f', { italic: true, align: 'center' }),
    tplTxt(page, 'NOMBRES', 140, 450, 800, 64, '#40263d', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Sábado 12 de abril · 18 hs', 140, 620, 800, 34, '#6d4a2f', { align: 'center' }),
    tplTxt(page, 'Salón Los Jazmines · Dirección 123', 140, 700, 800, 30, '#8a6a4a', { align: 'center' }),
    tplTxt(page, '¡Te esperamos!', 140, 850, 800, 36, '#40263d', { weight: 700, align: 'center' }),
  ]),
  categoryTemplate('invitacion-baby', 'Baby shower', 'Corazones pastel para celebrar la llegada.', 'Invitaciones', 1080, 1350, '#fdf2f7', (page) => [
    tplBg(page, FONDOS.coquette),
    tplTxt(page, 'BABY SHOWER', 90, 260, 900, 78, '#8a3a5c', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'en honor a', 90, 390, 900, 34, '#a06a8b', { italic: true, align: 'center' }),
    tplTxt(page, 'LA FUTURA MAMÁ', 90, 450, 900, 54, '#40263d', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Domingo 5 · 16 hs', 90, 580, 900, 36, '#6d4a5a', { align: 'center' }),
    tplTxt(page, 'Traé algo rico para compartir', 90, 650, 900, 28, '#8a6a7d', { align: 'center' }),
  ]),
  categoryTemplate('menu-elegante', 'Menú elegante', 'Mármol oscuro con platos y precios prolijos.', 'Menús', 1080, 1350, '#17130f', (page) => [
    tplBg(page, FONDOS.marmol),
    tplTxt(page, 'MENÚ', 140, 110, 800, 84, '#e8d9b0', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'ENTRADAS', 140, 260, 800, 34, '#c9a86a', { font: "'Bebas Neue'", align: 'center' }),
    tplTxt(page, 'Bruschetta de tomate ........ $4.500', 190, 330, 700, 30, '#f2ead8', { align: 'center' }),
    tplTxt(page, 'Empanadas (2 u.) ................ $3.800', 190, 390, 700, 30, '#f2ead8', { align: 'center' }),
    tplTxt(page, 'PLATOS FUERTES', 140, 520, 800, 34, '#c9a86a', { font: "'Bebas Neue'", align: 'center' }),
    tplTxt(page, 'Milanesa con papas ........... $9.500', 190, 590, 700, 30, '#f2ead8', { align: 'center' }),
    tplTxt(page, 'Pasta del día .................... $8.200', 190, 650, 700, 30, '#f2ead8', { align: 'center' }),
    tplTxt(page, 'POSTRES', 140, 780, 800, 34, '#c9a86a', { font: "'Bebas Neue'", align: 'center' }),
    tplTxt(page, 'Flan casero ...................... $3.500', 190, 850, 700, 30, '#f2ead8', { align: 'center' }),
  ]),
  categoryTemplate('menu-cafe', 'Menú de café', 'Papel vintage para cafetería o casa de té.', 'Menús', 1080, 1350, '#f7efe2', (page) => [
    tplBg(page, FONDOS.papel),
    tplTxt(page, 'CAFÉ', 140, 120, 800, 80, '#5a3d26', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Desayunos · Meriendas · Tartas', 140, 225, 800, 30, '#8a6a4a', { italic: true, align: 'center' }),
    tplTxt(page, 'Café con leche + medialuna ... $3.200', 190, 350, 700, 31, '#4a3524', { align: 'center' }),
    tplTxt(page, 'Tostado de jamón y queso ..... $4.800', 190, 420, 700, 31, '#4a3524', { align: 'center' }),
    tplTxt(page, 'Torta del día ...................... $3.900', 190, 490, 700, 31, '#4a3524', { align: 'center' }),
    tplTxt(page, 'Jugo natural ...................... $2.800', 190, 560, 700, 31, '#4a3524', { align: 'center' }),
    tplTxt(page, 'Te esperamos abierto de 8 a 20 hs', 140, 720, 800, 28, '#8a6a4a', { italic: true, align: 'center' }),
  ]),
  categoryTemplate('catalogo-productos', 'Catálogo de productos', 'Grilla de productos con foto, nombre y precio.', 'Catálogos', 1080, 1350, '#ffffff', (page) => {
    const productos: Array<{ el: string; nombre: string; precio: string }> = [
      { el: ELEMENTOS.comida1, nombre: 'Producto 1', precio: '$ 1.000' },
      { el: ELEMENTOS.comida2, nombre: 'Producto 2', precio: '$ 1.500' },
      { el: ELEMENTOS.comida3, nombre: 'Producto 3', precio: '$ 2.000' },
      { el: ELEMENTOS.comida4, nombre: 'Producto 4', precio: '$ 2.500' },
    ]
    const nodes: SceneNode[] = [
      tplTxt(page, 'CATÁLOGO', 90, 70, 900, 64, '#241d2e', { font: 'Anton', align: 'center' }),
    ]
    productos.forEach((prod, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      const x = 80 + col * 480
      const y = 200 + row * 540
      nodes.push(tplImg(page, `${import.meta.env.BASE_URL}${prod.el}`, x, y, 440, 380))
      nodes.push(tplTxt(page, prod.nombre, x, y + 400, 440, 32, '#241d2e', { weight: 700, align: 'center' }))
      nodes.push(tplTxt(page, prod.precio, x, y + 448, 440, 30, '#7c5cff', { align: 'center' }))
    })
    return nodes
  }),
  categoryTemplate('lista-precios', 'Lista de precios', 'Servicios y precios para salón o taller.', 'Listas de precios', 1080, 1350, '#f7efe2', (page) => [
    tplBg(page, FONDOS.papel),
    tplImg(page, `${import.meta.env.BASE_URL}${ELEMENTOS.peluquera}`, 770, 90, 240, 240),
    tplTxt(page, 'PRECIOS', 90, 120, 640, 72, '#40263d', { font: 'Anton' }),
    tplTxt(page, 'Salón · Todos los días', 90, 220, 640, 30, '#8a6a4a', { italic: true }),
    tplTxt(page, 'Corte ............................ $6.000', 90, 340, 900, 32, '#40263d'),
    tplTxt(page, 'Color completo ............... $18.000', 90, 410, 900, 32, '#40263d'),
    tplTxt(page, 'Tratamiento ................... $9.500', 90, 480, 900, 32, '#40263d'),
    tplTxt(page, 'Manicuría ....................... $5.000', 90, 550, 900, 32, '#40263d'),
    tplTxt(page, 'Turnos por WhatsApp', 90, 700, 900, 32, '#7c5cff', { weight: 700, align: 'center' }),
  ]),
  categoryTemplate('diploma-clasico', 'Diploma clásico', 'Certificado elegante con bordes y firmas.', 'Diplomas', 1600, 1131, '#fbf7ee', (page) => [
    tplBg(page, FONDOS.papel),
    tplBorderRect(page, 50, 50, 1500, 1031, '#8a6a4a', 4, 4),
    tplBorderRect(page, 78, 78, 1444, 975, '#8a6a4a', 2, 4),
    tplTxt(page, 'DIPLOMA', 200, 190, 1200, 110, '#40263d', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'se otorga a', 200, 360, 1200, 36, '#8a6a4a', { italic: true, align: 'center' }),
    tplTxt(page, 'TU NOMBRE', 200, 440, 1200, 80, '#241d2e', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'por completar el curso de Diseño Gráfico', 200, 590, 1200, 36, '#5a4a3a', { align: 'center' }),
    tplTxt(page, 'Firma', 250, 850, 350, 30, '#8a6a4a', { align: 'center' }),
    tplTxt(page, 'Fecha', 1000, 850, 350, 30, '#8a6a4a', { align: 'center' }),
  ]),
  categoryTemplate('diploma-torneo', 'Diploma de torneo', 'Campeón gamer con estrella dorada.', 'Diplomas', 1600, 1131, '#14100a', (page) => [
    tplBg(page, FONDOS.esports),
    tplStar(page, 720, 120, 160, '#ffd23f'),
    tplTxt(page, 'CAMPEÓN', 200, 320, 1200, 120, '#ffffff', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'TU NOMBRE', 200, 500, 1200, 64, '#ffd23f', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Torneo Apertura 2026 · MVP', 200, 620, 1200, 36, '#e8dcc0', { align: 'center' }),
  ]),
  categoryTemplate('calendario-mes', 'Calendario del mes', 'Grilla mensual lista para marcar fechas.', 'Calendarios', 1080, 1350, '#f4f7ef', (page) => {
    const nodes: SceneNode[] = [
      tplBg(page, FONDOS.botanicos),
      tplRect(page, 60, 300, 960, 980, '#ffffff', 20),
      tplTxt(page, 'ABRIL 2026', 90, 110, 900, 72, '#2f4a2f', { font: 'Anton', align: 'center' }),
    ]
    const dias = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
    dias.forEach((dia, i) => {
      nodes.push(
        tplTxt(page, dia, 90 + i * 130, 340, 110, 30, '#8a6a4a', { weight: 700, align: 'center' }),
      )
    })
    for (let day = 1; day <= 35; day++) {
      const col = (day - 1) % 7
      const row = Math.floor((day - 1) / 7)
      nodes.push(tplRect(page, 85 + col * 130, 400 + row * 160, 110, 140, '#f4f7ef', 10))
      if (day <= 30) {
        nodes.push(
          tplTxt(page, String(day), 85 + col * 130, 420 + row * 160, 110, 32, '#3c4a3c', { align: 'center' }),
        )
      }
    }
    return nodes
  }),
  categoryTemplate('etiqueta-producto', 'Etiqueta de producto', 'Etiqueta lista para frascos y paquetes.', 'Etiquetas', 1080, 720, '#ffffff', (page) => [
    tplRect(page, 40, 40, 1000, 640, '#fdf6ee', 24),
    tplFoto(page, 90, 160, 400, 400, true),
    tplTxt(page, 'TU MARCA', 540, 200, 460, 64, '#40263d', { font: 'Anton' }),
    tplTxt(page, 'Miel artesanal', 540, 295, 460, 38, '#8a5a33', { italic: true }),
    tplTxt(page, 'Contenido neto 500 g', 540, 380, 460, 30, '#6d4a3a'),
    tplTxt(page, 'hecho a mano', 540, 440, 460, 28, '#a06a4a'),
  ]),
  categoryTemplate('youtube-thumb', 'Miniatura de YouTube', 'Texto gigante sobre graffiti para el thumbnail.', 'YouTube', 1280, 720, '#120e1c', (page) => [
    tplBg(page, FONDOS.graffiti),
    tplTxt(page, '¡NO LO VAS', 60, 130, 1160, 150, '#ffd23f', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'A CREER!', 60, 310, 1160, 150, '#ffffff', { font: 'Anton', align: 'center' }),
    tplRect(page, 440, 540, 400, 70, '#ff3355', 35),
    tplTxt(page, 'MIRÁ EL VIDEO', 440, 560, 400, 34, '#ffffff', { font: 'Anton', align: 'center' }),
  ]),
  categoryTemplate('infografia-pasos', 'Infografía de pasos', 'Cuatro pasos numerados en vertical.', 'Infografías', 1080, 1920, '#ffffff', (page) => {
    const nodes: SceneNode[] = [
      tplRect(page, 0, 0, 1080, 300, '#241d2e'),
      tplTxt(page, 'CÓMO FUNCIONA', 90, 90, 900, 72, '#ffffff', { font: 'Anton', align: 'center' }),
    ]
    const pasos = [
      ['1', 'Elegí tu plantilla', 'Hay diseños para todo: flyers, menús, invitaciones y más.'],
      ['2', 'Cambiá textos y fotos', 'Cada cosa se toca y se edita por separado.'],
      ['3', 'Sumá tu estilo', 'Colores, fondos, stickers y animaciones.'],
      ['4', 'Descargá y compartí', 'Listo para imprimir o subir a redes.'],
    ] as const
    pasos.forEach(([num, titulo, cuerpo], i) => {
      const y = 380 + i * 380
      nodes.push(tplEllipse(page, 110, y, 130, 130, '#7c5cff'))
      nodes.push(tplTxt(page, num, 110, y + 32, 130, 64, '#ffffff', { font: 'Anton', align: 'center' }))
      nodes.push(tplTxt(page, titulo, 290, y + 10, 700, 44, '#241d2e', { weight: 700 }))
      nodes.push(tplTxt(page, cuerpo, 290, y + 70, 700, 30, '#6d6784', { height: 80 }))
    })
    return nodes
  }),
  categoryTemplate('portada-libro', 'Portada de libro', 'Título grande sobre galaxia, autor al pie.', 'Portadas', 1080, 1620, '#0b0b14', (page) => [
    tplBg(page, FONDOS.galaxias),
    tplStar(page, 130, 180, 60, '#ffd23f'),
    tplStar(page, 890, 300, 44, '#ffd23f'),
    tplTxt(page, 'EL ÚLTIMO', 90, 520, 900, 120, '#ffffff', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'REINO', 90, 660, 900, 120, '#ffd23f', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'Una aventura de fantasía', 90, 830, 900, 36, '#cfd4ff', { italic: true, align: 'center' }),
    tplTxt(page, 'AUTOR APELLIDO', 90, 1420, 900, 36, '#ffffff', { font: "'Bebas Neue'", align: 'center' }),
  ]),
  categoryTemplate('agradecimiento', 'Tarjeta de agradecimiento', '“¡Gracias!” sobre corazones delicados.', 'Agradecimiento', 1080, 1080, '#fdf2f7', (page) => [
    tplBg(page, FONDOS.corazones),
    tplTxt(page, '¡Gracias!', 90, 380, 900, 120, '#8a3a5c', { font: 'Anton', align: 'center' }),
    tplTxt(page, 'por formar parte de este momento', 90, 540, 900, 36, '#6d4a5a', { italic: true, align: 'center' }),
    tplTxt(page, '— Con amor, tu nombre —', 90, 640, 900, 32, '#a06a8b', { align: 'center' }),
  ]),
  categoryTemplate('estampado-remera', 'Estampado para remera', 'Diseño gamer listo para estampar al centro.', 'Ropa y estampados', 1080, 1080, '#f3efe8', (page) => [
    tplRect(page, 290, 200, 500, 640, '#241d2e', 30),
    tplRect(page, 170, 220, 160, 260, '#241d2e', 30),
    tplRect(page, 750, 220, 160, 260, '#241d2e', 30),
    tplImg(page, `${import.meta.env.BASE_URL}${ELEMENTOS.mando}`, 340, 330, 400, 300),
    tplTxt(page, 'JUGÁ EN SERIO', 190, 880, 700, 52, '#241d2e', { font: 'Anton', align: 'center' }),
  ]),
]

const PRESENTACION_TEMPLATES: Template[] = [
  {
    id: 'presentacion-portada',
    name: 'Presentación · Portada',
    description: 'Dos láminas: portada cinemática y contenido.',
    category: 'Presentaciones',
    presetId: 'ig-post',
    swatches: ['#0b0b14'],
    build: () => {
      const cover = tplPage(1920, 1080, '#0b0b14')
      const content = tplPage(1920, 1080, '#ffffff')
      return parseDocument({
        id: createId('d'),
        name: 'Presentación',
        pages: [
          {
            ...cover,
            nodes: [
              tplBg(cover, FONDOS.galaxias),
              tplTxt(cover, 'TU PRESENTACIÓN', 160, 380, 1600, 140, '#ffffff', { font: 'Anton', align: 'center' }),
              tplTxt(cover, 'Nombre del autor · 2026', 160, 580, 1600, 40, '#cfd4ff', { align: 'center' }),
            ],
          },
          {
            ...content,
            nodes: [
              tplTxt(content, 'Título de la lámina', 140, 120, 1640, 84, '#241d2e', { font: 'Anton' }),
              tplTxt(content, '• Primera idea importante', 140, 300, 1640, 44, '#3c3650'),
              tplTxt(content, '• Segunda idea importante', 140, 420, 1640, 44, '#3c3650'),
              tplTxt(content, '• Cierre y próximo paso', 140, 540, 1640, 44, '#3c3650'),
            ],
          },
        ],
      })
    },
  },
]

export const TEMPLATES: Template[] = [
  cumpleCollage,
  aniversarioClan,
  colaboracionClan,
  ...BIBLIOTECA_TEMPLATES,
  ...NATIVO_TEMPLATES,
  ...COLLAGE_TEMPLATES,
  ...CATEGORY_TEMPLATES,
  ...PRESENTACION_TEMPLATES,
]

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'Promos',
  'Gastronomía',
  'Eventos',
  'Invitaciones',
  'Tarjetas',
  'Historias',
  'Reels',
  'Tarjetas personales',
  'Currículums',
  'Flyers',
  'Logotipos',
  'Menús',
  'Catálogos',
  'Listas de precios',
  'Diplomas',
  'Presentaciones',
  'Calendarios',
  'Etiquetas',
  'YouTube',
  'Infografías',
  'Portadas',
  'Agradecimiento',
  'Ropa y estampados',
]

export function templatesByCategory(category: TemplateCategory | 'Todas'): Template[] {
  if (category === 'Todas') return TEMPLATES
  return TEMPLATES.filter((template) => template.category === category)
}
