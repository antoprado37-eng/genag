import type { DesignDocument, Page } from './document/schema'
import type { Preview } from './preview'
import { parseDocument } from './document/schema'
import { createId, createImageNode } from './document/factory'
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
    description: 'Huecos listos para tus fotos: soltalas o cambialas una por una.',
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
      artwork.locked = true
      return parseDocument({
        id: createId('d'),
        name: `Collage ${entry.name}`,
        pages: [{ ...page, nodes: [...slots, artwork] }],
      })
    },
  }
}

const COLLAGE_TEMPLATES: Template[] = (collagesIndex as CollageEntry[]).map(collageTemplate)

export const TEMPLATES: Template[] = [
  cumpleCollage,
  aniversarioClan,
  colaboracionClan,
  ...BIBLIOTECA_TEMPLATES,
  ...NATIVO_TEMPLATES,
  ...COLLAGE_TEMPLATES,
]

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'Promos',
  'Gastronomía',
  'Eventos',
  'Invitaciones',
  'Tarjetas',
  'Historias',
  'Reels',
]

export function templatesByCategory(category: TemplateCategory | 'Todas'): Template[] {
  if (category === 'Todas') return TEMPLATES
  return TEMPLATES.filter((template) => template.category === category)
}
