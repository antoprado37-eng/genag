import { createDocument, createEllipseNode, createRectNode, createTextNode } from './document/factory'
import type {
  DesignDocument,
  NodeAnimation,
  Page,
  PageGradient,
  RectNode,
  SceneNode,
  TextNode,
} from './document/schema'
import type { MotionPreset } from './editor/motion'
import type { Preview } from './preview'
import { parseDocument } from './document/schema'
import { DEFAULT_PRESET, PRESETS, type Preset } from './formats'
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

const IMPACT = 'Anton, Impact, "Arial Black", sans-serif'
const SERIF = 'Georgia, serif'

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

type TextInput = {
  text: string
  x: number
  y: number
  width: number
  fontSize: number
  fontFamily?: string
  fontWeight?: 400 | 700
  fontStyle?: 'normal' | 'italic'
  textAlign?: 'left' | 'center' | 'right'
  lineHeight?: number
  letterSpacing?: number
  underline?: boolean
  linethrough?: boolean
  overline?: boolean
  textDecorationColor?: string | null
  textCurve?: TextNode['textCurve']
  fill?: string
  opacity?: number
  rotation?: number
  height?: number
  stroke?: string
  strokeWidth?: number
  shadow?: TextNode['shadow']
  textBackground?: string | null
  animation?: TextNode['animation']
}

type RectInput = {
  x: number
  y: number
  width: number
  height: number
  fill?: string
  stroke?: string
  strokeWidth?: number
  radius?: number
  rotation?: number
  opacity?: number
  animation?: RectNode['animation']
}

type Layout = (page: Page) => {
  background: string
  gradient?: PageGradient
  nodes: SceneNode[]
}

/** Animación de entrada: qué hace, cuánto espera y cuánto dura. */
function motion(preset: MotionPreset, delay = 0, duration = 0.6): NonNullable<NodeAnimation> {
  return { preset, delay, duration }
}

function text(page: Page, input: TextInput): TextNode {
  const base = createTextNode(page, input.text)
  return {
    ...base,
    ...input,
    height: input.height ?? Math.round(input.fontSize * (input.lineHeight ?? 1.2) * 1.3),
  }
}

function rect(page: Page, input: RectInput): RectNode {
  return { ...createRectNode(page), ...input }
}

function ellipse(page: Page, input: RectInput): SceneNode {
  return { ...createEllipseNode(page), ...input }
}

function presetOf(id: string): Preset {
  return PRESETS.find((preset) => preset.id === id) ?? DEFAULT_PRESET
}

function defineTemplate(
  base: Omit<Template, 'build' | 'swatches'> & { swatches: string[] },
  layout: Layout,
): Template {
  return {
    ...base,
    build: () => {
      const preset = presetOf(base.presetId)
      const doc = createDocument(base.name, preset)
      const page = doc.pages[0]
      if (!page) return doc
      const result = layout(page)
      page.background = result.background
      if (result.gradient) page.gradient = result.gradient
      page.nodes = result.nodes
      return doc
    },
  }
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

const genagPost = defineTemplate(
  {
    id: 'genag-promo',
    name: 'Genag · Promo',
    description: 'Oscuro, lima y tipografía enorme. Para anunciar tu marca.',
    category: 'Promos',
    presetId: 'ig-post',
    swatches: ['#0b0b0d', '#c6ff00', '#7c5cff'],
  },
  (page) => {
    const W = page.width
    const H = page.height
    return {
      background: '#0b0b0d',
      gradient: { from: '#163000', to: '#0b0b0d', angle: 135 },
      nodes: [
        ellipse(page, { x: -220, y: -260, width: 700, height: 700, fill: '#c6ff00' }),
        ellipse(page, { x: W - 210, y: 200, width: 160, height: 160, fill: '#7c5cff' }),
        rect(page, { x: 0, y: H - 200, width: W, height: 200, fill: '#c6ff00' }),
        text(page, {
          text: 'GENAG',
          x: 64,
          y: 210,
          width: 952,
          fontSize: 220,
          fontFamily: IMPACT,
          fontWeight: 700,
          lineHeight: 0.9,
          fill: '#f8fafc',
        }),
        text(page, {
          text: 'DISEÑO QUE VENDE',
          x: 70,
          y: 470,
          width: 940,
          fontSize: 54,
          fontWeight: 700,
          fill: '#c6ff00',
        }),
        text(page, {
          text: 'Flyers, menús y contenido para tu negocio.',
          x: 70,
          y: 550,
          width: 830,
          fontSize: 34,
          fill: '#a1a1aa',
        }),
        text(page, {
          text: 'PEDINOS TU PRESUPUESTO',
          x: 64,
          y: H - 128,
          width: 800,
          fontSize: 38,
          fontWeight: 700,
          fill: '#0b0b0d',
        }),
        text(page, {
          text: 'genag.ar',
          x: W - 290,
          y: H - 118,
          width: 220,
          fontSize: 32,
          textAlign: 'right',
          fill: '#0b0b0d',
        }),
      ],
    }
  },
)

const ofertaFlash = defineTemplate(
  {
    id: 'oferta-flash',
    name: 'Oferta flash',
    description: 'Promo con urgencia: rojo, precio grande y llamado a la acción.',
    category: 'Promos',
    presetId: 'ig-post',
    swatches: ['#fff7ed', '#e11d48', '#111827'],
  },
  (page) => {
    const W = page.width
    return {
      background: '#fff7ed',
      nodes: [
        rect(page, {
          x: 520,
          y: -180,
          width: 860,
          height: 860,
          fill: '#e11d48',
          rotation: -10,
        }),
        ellipse(page, { x: -140, y: 760, width: 380, height: 380, fill: '#f59e0b' }),
        text(page, {
          text: '2×1',
          x: 54,
          y: 140,
          width: 660,
          fontSize: 300,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#111827',
        }),
        text(page, {
          text: 'SOLO HOY',
          x: 70,
          y: 470,
          width: 520,
          fontSize: 66,
          fontWeight: 700,
          fill: '#e11d48',
        }),
        text(page, {
          text: 'En todos los combos',
          x: 70,
          y: 560,
          width: 520,
          fontSize: 36,
          fill: '#44403c',
        }),
        rect(page, { x: 60, y: 700, width: 380, height: 98, radius: 49, fill: '#111827' }),
        text(page, {
          text: 'PEDILO YA',
          x: 60,
          y: 726,
          width: 380,
          height: 54,
          fontSize: 32,
          fontWeight: 700,
          textAlign: 'center',
          fill: '#ffffff',
        }),
        text(page, {
          text: 'Delivery hasta las 23',
          x: 60,
          y: 830,
          width: 460,
          fontSize: 28,
          fill: '#57534e',
        }),
        text(page, {
          text: 'VÁLIDO SOLO CON ESTE POST',
          x: W - 420,
          y: 950,
          width: 360,
          fontSize: 24,
          textAlign: 'right',
          fill: '#9f1239',
        }),
      ],
    }
  },
)

const menuDelDia = defineTemplate(
  {
    id: 'menu-del-dia',
    name: 'Menú del día',
    description: 'Carta lista para imprimir, con platos, precios y línea de pedidos.',
    category: 'Gastronomía',
    presetId: 'menu-a4',
    swatches: ['#fbf7ee', '#14532d', '#bef264'],
  },
  (page) => {
    const W = page.width
    const H = page.height
    const dishes = [
      { name: 'Milanesa napolitana', detail: 'Con papas rústicas y ensalada', price: '$ 8.900' },
      { name: 'Risotto de hongos', detail: 'Queso parmesano y tomillo', price: '$ 9.400' },
      { name: 'Pollo al limón', detail: 'Puré de calabaza asado', price: '$ 8.200' },
      { name: 'Pastel de papa', detail: 'Receta de la casa, con huevo', price: '$ 7.800' },
    ]
    const nodes: SceneNode[] = [
      rect(page, { x: 0, y: 0, width: W, height: 620, fill: '#14532d' }),
      text(page, {
        text: 'MENÚ',
        x: 150,
        y: 120,
        width: 1100,
        fontSize: 300,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#f8fafc',
      }),
      text(page, {
        text: 'DEL DÍA',
        x: 160,
        y: 430,
        width: 1100,
        fontSize: 110,
        fontWeight: 700,
        fill: '#bef264',
      }),
      text(page, {
        text: 'LUNES A VIERNES · 12 A 15 HS',
        x: 165,
        y: 740,
        width: 1500,
        fontSize: 52,
        fill: '#3f3f46',
      }),
      rect(page, { x: 165, y: 850, width: W - 330, height: 4, fill: '#d6d3d1' }),
    ]

    dishes.forEach((dish, index) => {
      const y = 960 + index * 390
      nodes.push(
        text(page, {
          text: dish.name,
          x: 165,
          y,
          width: 1500,
          fontSize: 92,
          fontWeight: 700,
          fill: '#1c1917',
        }),
        text(page, {
          text: dish.detail,
          x: 165,
          y: y + 112,
          width: 1500,
          fontSize: 44,
          fill: '#78716c',
        }),
        text(page, {
          text: dish.price,
          x: W - 650,
          y,
          width: 485,
          fontSize: 92,
          fontWeight: 700,
          textAlign: 'right',
          fill: '#14532d',
        }),
        rect(page, { x: 165, y: y + 230, width: W - 330, height: 2, fill: '#e7e5e4' }),
      )
    })

    nodes.push(
      text(page, {
        text: 'Incluye pan de campo y bebida. Opción vegetariana disponible.',
        x: 165,
        y: 2590,
        width: 2000,
        fontSize: 40,
        fill: '#78716c',
      }),
      rect(page, { x: 0, y: H - 300, width: W, height: 300, fill: '#14532d' }),
      text(page, {
        text: 'PEDIDOS AL 11 5555-5555',
        x: 160,
        y: H - 205,
        width: W - 320,
        fontSize: 76,
        fontWeight: 700,
        textAlign: 'center',
        fill: '#f8fafc',
      }),
      text(page, {
        text: 'Av. Siempre Viva 1234 · Buenos Aires',
        x: 160,
        y: H - 100,
        width: W - 320,
        fontSize: 40,
        textAlign: 'center',
        fill: '#bef264',
      }),
    )

    return { background: '#fbf7ee', nodes }
  },
)

const invitacion = defineTemplate(
  {
    id: 'invitacion-clasica',
    name: 'Invitación clásica',
    description: 'Papel crema, serif y detalles terracota. Bodas y celebraciones.',
    category: 'Invitaciones',
    presetId: 'invite',
    swatches: ['#f6ede2', '#c97b5a', '#3f2d23'],
  },
  (page) => {
    const W = page.width
    const H = page.height
    return {
      background: '#f6ede2',
      nodes: [
        rect(page, {
          x: 90,
          y: 90,
          width: W - 180,
          height: H - 180,
          fill: '#f6ede2',
          stroke: '#c8a27a',
          strokeWidth: 3,
        }),
        ellipse(page, { x: W / 2 - 190, y: 210, width: 380, height: 380, fill: '#c97b5a' }),
        text(page, {
          text: 'NOS CASAMOS',
          x: 200,
          y: 700,
          width: W - 400,
          fontSize: 64,
          fontWeight: 700,
          textAlign: 'center',
          fill: '#8a5a44',
        }),
        text(page, {
          text: 'Camila & Julián',
          x: 140,
          y: 810,
          width: W - 280,
          fontSize: 150,
          fontFamily: SERIF,
          fontStyle: 'italic',
          textAlign: 'center',
          fill: '#3f2d23',
        }),
        rect(page, { x: W / 2 - 150, y: 1060, width: 300, height: 2, fill: '#c8a27a' }),
        text(page, {
          text: 'SÁBADO 14 DE MARZO · 19 HS',
          x: 200,
          y: 1140,
          width: W - 400,
          fontSize: 48,
          textAlign: 'center',
          fill: '#6b4c3b',
        }),
        text(page, {
          text: 'Salón Las Acacias · Buenos Aires',
          x: 200,
          y: 1230,
          width: W - 400,
          fontSize: 40,
          textAlign: 'center',
          fill: '#8a6a56',
        }),
        text(page, {
          text: 'C & J',
          x: 200,
          y: 1500,
          width: W - 400,
          fontSize: 90,
          fontFamily: SERIF,
          textAlign: 'center',
          fill: '#c8a27a',
        }),
        text(page, {
          text: 'Confirmá tu asistencia antes del 1 de marzo',
          x: 250,
          y: 1800,
          width: W - 500,
          fontSize: 36,
          textAlign: 'center',
          fill: '#8a6a56',
        }),
      ],
    }
  },
)

const recital = defineTemplate(
  {
    id: 'flyer-recital',
    name: 'Flyer de recital',
    description: 'Noche, sol naranja y tipografía gigante para eventos.',
    category: 'Eventos',
    presetId: 'flyer-a4',
    swatches: ['#140a22', '#f97316', '#c6ff00'],
  },
  (page) => {
    const W = page.width
    return {
      background: '#140a22',
      nodes: [
        ellipse(page, { x: 380, y: 380, width: 1720, height: 1720, fill: '#f97316' }),
        rect(page, { x: 0, y: 2380, width: W, height: 1130, fill: '#0b0712' }),
        text(page, {
          text: 'NOCHE',
          x: 120,
          y: 300,
          width: 2240,
          fontSize: 480,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#f8fafc',
        }),
        text(page, {
          text: 'ELECTRÓNICA',
          x: 120,
          y: 850,
          width: 2300,
          fontSize: 350,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#c6ff00',
        }),
        text(page, {
          text: 'SÁBADO 21 · 23 HS',
          x: 130,
          y: 1430,
          width: 1500,
          fontSize: 110,
          fontWeight: 700,
          fill: '#f8fafc',
        }),
        text(page, {
          text: 'CLUB ORBITA · AV. SIEMPRE VIVA 1234',
          x: 130,
          y: 1590,
          width: 2100,
          fontSize: 64,
          fill: '#e4e4e7',
        }),
        text(page, {
          text: 'DJ SET EN VIVO',
          x: 130,
          y: 2540,
          width: 1500,
          fontSize: 110,
          fontWeight: 700,
          fill: '#c6ff00',
        }),
        text(page, {
          text: 'Entradas desde $8.000',
          x: 130,
          y: 2700,
          width: 1500,
          fontSize: 82,
          fill: '#f8fafc',
        }),
        text(page, {
          text: 'IG @nocheelectronica',
          x: 130,
          y: 3200,
          width: 1700,
          fontSize: 60,
          fill: '#a1a1aa',
        }),
      ],
    }
  },
)

const historiaTips = defineTemplate(
  {
    id: 'historia-tips',
    name: 'Historia · 3 tips',
    description: 'Historia limpia con tres tarjetas para consejos rápidos.',
    category: 'Historias',
    presetId: 'ig-story',
    swatches: ['#f4f4f5', '#18181b', '#7c5cff'],
  },
  (page) => {
    const tips = [
      { number: '01', title: 'Elegí un solo mensaje', body: 'Si el flyer dice todo, no dice nada.' },
      { number: '02', title: 'Usá 2 tipografías', body: 'Una para el título y otra para el texto.' },
      { number: '03', title: 'Dejá aire', body: 'El espacio vacío también comunica.' },
    ]
    const nodes: SceneNode[] = [
      text(page, {
        text: '3 TIPS',
        x: 90,
        y: 140,
        width: 920,
        fontSize: 150,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#18181b',
        animation: motion('pop', 0.1),
      }),
      text(page, {
        text: 'para que tu negocio venda más en Instagram',
        x: 92,
        y: 340,
        width: 850,
        fontSize: 46,
        fill: '#52525b',
        animation: motion('fade', 0.45),
      }),
    ]

    tips.forEach((tip, index) => {
      const y = 520 + index * 340
      const delay = 0.7 + index * 0.35
      nodes.push(
        rect(page, {
          x: 90,
          y,
          width: 900,
          height: 300,
          radius: 24,
          fill: '#ffffff',
          stroke: '#e4e4e7',
          strokeWidth: 2,
          animation: motion('rise', delay),
        }),
        text(page, {
          text: tip.number,
          x: 130,
          y: y + 46,
          width: 120,
          fontSize: 58,
          fontFamily: IMPACT,
          fill: '#7c5cff',
          animation: motion('fade', delay + 0.1),
        }),
        text(page, {
          text: tip.title,
          x: 280,
          y: y + 62,
          width: 650,
          fontSize: 44,
          fontWeight: 700,
          fill: '#18181b',
          animation: motion('fade', delay + 0.1),
        }),
        text(page, {
          text: tip.body,
          x: 280,
          y: y + 130,
          width: 640,
          fontSize: 32,
          fill: '#71717a',
          animation: motion('fade', delay + 0.15),
        }),
      )
    })

    nodes.push(
      rect(page, {
        x: 90,
        y: 1640,
        width: 900,
        height: 120,
        radius: 60,
        fill: '#18181b',
        animation: motion('zoom', 1.9),
      }),
      text(page, {
        text: 'GUARDÁ ESTE POST',
        x: 90,
        y: 1680,
        width: 900,
        height: 56,
        fontSize: 32,
        fontWeight: 700,
        textAlign: 'center',
        fill: '#ffffff',
        animation: motion('fade', 2.05),
      }),
    )

    return { background: '#f4f4f5', nodes }
  },
)

const tarjetaGenag = defineTemplate(
  {
    id: 'tarjeta-genag',
    name: 'Tarjeta Genag',
    description: 'Tarjeta personal oscura con acento lima. Lista para tu marca.',
    category: 'Tarjetas',
    presetId: 'tarjeta',
    swatches: ['#0f172a', '#c6ff00', '#f8fafc'],
  },
  (page) => ({
    background: '#0f172a',
    nodes: [
      rect(page, { x: 0, y: 0, width: 14, height: page.height, fill: '#c6ff00' }),
      ellipse(page, { x: 720, y: 80, width: 220, height: 220, fill: '#c6ff00' }),
      text(page, {
        text: 'G',
        x: 720,
        y: 110,
        width: 220,
        height: 170,
        fontSize: 150,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#0f172a',
      }),
      text(page, {
        text: 'GENAG',
        x: 70,
        y: 160,
        width: 560,
        fontSize: 66,
        fontWeight: 700,
        fill: '#f8fafc',
      }),
      text(page, {
        text: 'ESTUDIO DE DISEÑO',
        x: 72,
        y: 244,
        width: 560,
        fontSize: 30,
        fill: '#c6ff00',
      }),
      text(page, {
        text: 'hola@genag.ar · @genag',
        x: 72,
        y: 430,
        width: 650,
        fontSize: 26,
        fill: '#94a3b8',
      }),
    ],
  }),
)

const reelHook = defineTemplate(
  {
    id: 'reel-hook',
    name: 'Reel · Hook',
    description: 'Primera placa para un reel: tres palabras enormes y un CTA.',
    category: 'Reels',
    presetId: 'video-9-16',
    swatches: ['#0a0a0a', '#c6ff00', '#7c5cff'],
  },
  (page) => {
    const W = page.width
    return {
      background: '#0a0a0a',
      nodes: [
        ellipse(page, {
          x: W - 320,
          y: 60,
          width: 260,
          height: 260,
          fill: '#7c5cff',
          animation: motion('pulse'),
        }),
        text(page, {
          text: 'ESTO',
          x: 70,
          y: 220,
          width: 960,
          fontSize: 240,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#fafafa',
          animation: motion('rise', 0.1),
        }),
        text(page, {
          text: 'CAMBIA',
          x: 70,
          y: 470,
          width: 1000,
          fontSize: 240,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#c6ff00',
          animation: motion('pop', 0.45),
        }),
        text(page, {
          text: 'TODO',
          x: 70,
          y: 720,
          width: 960,
          fontSize: 240,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#fafafa',
          animation: motion('rise', 0.8),
        }),
        text(page, {
          text: 'El error que casi todos cometen al diseñar su primer flyer.',
          x: 80,
          y: 1060,
          width: 900,
          fontSize: 52,
          fill: '#d4d4d8',
          animation: motion('fade', 1.3),
        }),
        rect(page, {
          x: 80,
          y: 1500,
          width: 640,
          height: 112,
          radius: 56,
          fill: '#c6ff00',
          animation: motion('zoom', 1.7),
        }),
        text(page, {
          text: 'MIRÁ HASTA EL FINAL',
          x: 80,
          y: 1534,
          width: 640,
          height: 56,
          fontSize: 30,
          fontWeight: 700,
          textAlign: 'center',
          fill: '#0a0a0a',
          animation: motion('fade', 1.9),
        }),
      ],
    }
  },
)

const genagNeon = defineTemplate(
  {
    id: 'genag-neon',
    name: 'Genag · Neón',
    description: 'Degradado violeta, contorno lima y brillo. Para un anuncio que frene el scroll.',
    category: 'Promos',
    presetId: 'ig-post',
    swatches: ['#08060f', '#c6ff00', '#7c5cff'],
  },
  (page) => ({
    background: '#08060f',
    gradient: { from: '#241046', to: '#05040a', angle: 160 },
    nodes: [
      ellipse(page, {
        x: 610,
        y: -170,
        width: 600,
        height: 600,
        fill: '#7c5cff',
        opacity: 0.55,
      }),
      text(page, {
        text: 'HACEMOS',
        x: 64,
        y: 170,
        width: 980,
        fontSize: 160,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#f8fafc',
        stroke: '#7c5cff',
        strokeWidth: 3,
      }),
      text(page, {
        text: 'QUE TU',
        x: 64,
        y: 345,
        width: 980,
        fontSize: 160,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#f8fafc',
      }),
      text(page, {
        text: 'MARCA',
        x: 58,
        y: 520,
        width: 1000,
        fontSize: 200,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#c6ff00',
        shadow: { color: '#c6ff00', blur: 34, offsetX: 0, offsetY: 0 },
      }),
      text(page, {
        text: 'VENDA',
        x: 64,
        y: 710,
        width: 1000,
        fontSize: 190,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#f8fafc',
        stroke: '#c6ff00',
        strokeWidth: 3,
      }),
      text(page, {
        text: 'Diseño estratégico para negocios reales.',
        x: 68,
        y: 930,
        width: 900,
        fontSize: 34,
        fill: '#d4d4d8',
      }),
      rect(page, { x: 0, y: 1000, width: 1080, height: 80, fill: '#c6ff00' }),
      text(page, {
        text: 'GENAG.AR',
        x: 64,
        y: 1018,
        width: 500,
        height: 44,
        fontSize: 36,
        fontWeight: 700,
        fill: '#0b0b0d',
      }),
      text(page, {
        text: '@genag',
        x: 700,
        y: 1018,
        width: 316,
        height: 44,
        fontSize: 32,
        textAlign: 'right',
        fill: '#0b0b0d',
      }),
    ],
  }),
)

const reelCierre = defineTemplate(
  {
    id: 'reel-cierre',
    name: 'Reel · Cierre',
    description: 'Placa final para reels: llamado a seguir y guardar, con estilo Genag.',
    category: 'Reels',
    presetId: 'video-9-16',
    swatches: ['#0a0a0a', '#c6ff00', '#f8fafc'],
  },
  (page) => {
    const W = page.width
    return {
      background: '#0a0a0a',
      gradient: { from: '#1a2b00', to: '#050505', angle: 160 },
      nodes: [
        ellipse(page, {
          x: W - 420,
          y: 1220,
          width: 620,
          height: 620,
          fill: '#c6ff00',
          animation: motion('pulse'),
        }),
        text(page, {
          text: 'SEGUÍ',
          x: 70,
          y: 260,
          width: 960,
          fontSize: 260,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#c6ff00',
          shadow: { color: '#c6ff00', blur: 30, offsetX: 0, offsetY: 0 },
          animation: motion('pop', 0.1),
        }),
        text(page, {
          text: 'PARA',
          x: 70,
          y: 520,
          width: 960,
          fontSize: 220,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#f8fafc',
          animation: motion('pop', 0.35),
        }),
        text(page, {
          text: 'MÁS',
          x: 70,
          y: 760,
          width: 960,
          fontSize: 260,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#c6ff00',
          animation: motion('pop', 0.6),
        }),
        text(page, {
          text: 'TIPS',
          x: 70,
          y: 1020,
          width: 960,
          fontSize: 220,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#f8fafc',
          animation: motion('pop', 0.85),
        }),
        text(page, {
          text: 'Guardá este reel y compartilo con alguien que diseña.',
          x: 76,
          y: 1360,
          width: 820,
          fontSize: 48,
          fill: '#d4d4d8',
          animation: motion('fade', 1.3),
        }),
        rect(page, {
          x: 70,
          y: 1620,
          width: 780,
          height: 110,
          radius: 55,
          fill: '#c6ff00',
          animation: motion('zoom', 1.6),
        }),
        text(page, {
          text: 'GENAG · DISEÑO QUE VENDE',
          x: 70,
          y: 1652,
          width: 780,
          height: 52,
          fontSize: 30,
          fontWeight: 700,
          textAlign: 'center',
          fill: '#0a0a0a',
          animation: motion('fade', 1.75),
        }),
        text(page, {
          text: '© genag.ar',
          x: 76,
          y: 1800,
          width: 400,
          fontSize: 28,
          fill: '#71717a',
          animation: motion('fade', 2),
        }),
      ],
    }
  },
)

const promoEfectivo = defineTemplate(
  {
    id: 'promo-efectivo',
    name: 'Promo efectivo',
    description: '10 % off pagando en efectivo o transferencia. Ideal para gastronomía y locales.',
    category: 'Promos',
    presetId: 'ig-post',
    swatches: ['#fff7ed', '#ea580c', '#111827'],
  },
  (page) => ({
    background: '#fff7ed',
    gradient: { from: '#ffedd5', to: '#fed7aa', angle: 135 },
    nodes: [
      ellipse(page, { x: -140, y: -160, width: 420, height: 420, fill: '#ea580c', opacity: 0.9 }),
      text(page, {
        text: '10%',
        x: 52,
        y: 130,
        width: 620,
        fontSize: 330,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#ffffff',
      }),
      text(page, {
        text: 'OFF',
        x: 600,
        y: 250,
        width: 430,
        fontSize: 190,
        fontFamily: IMPACT,
        fill: '#111827',
      }),
      text(page, {
        text: 'PAGANDO EN',
        x: 62,
        y: 520,
        width: 960,
        fontSize: 96,
        fontFamily: IMPACT,
        fill: '#111827',
      }),
      text(page, {
        text: 'EFECTIVO',
        x: 58,
        y: 620,
        width: 980,
        fontSize: 150,
        fontFamily: IMPACT,
        fill: '#ea580c',
      }),
      text(page, {
        text: 'o por transferencia',
        x: 64,
        y: 790,
        width: 900,
        fontSize: 58,
        fill: '#44403c',
      }),
      text(page, {
        text: 'Mostrá esta promo al pedir.',
        x: 64,
        y: 862,
        width: 900,
        fontSize: 38,
        fill: '#78716c',
      }),
      rect(page, { x: 0, y: 940, width: 1080, height: 140, fill: '#111827' }),
      text(page, {
        text: 'PEDÍ TU PEDIDO',
        x: 64,
        y: 966,
        width: 620,
        fontSize: 58,
        fontWeight: 700,
        fill: '#ffffff',
      }),
      text(page, {
        text: '11 5555 5555',
        x: 560,
        y: 966,
        width: 456,
        fontSize: 58,
        fontWeight: 700,
        textAlign: 'right',
        fill: '#c6ff00',
      }),
    ],
  }),
)

const tallerDiseno = defineTemplate(
  {
    id: 'taller-diseno',
    name: 'Taller de diseño',
    description: 'Flyer A4 para taller o curso, con fecha, modalidad y botón de reserva.',
    category: 'Eventos',
    presetId: 'flyer-a4',
    swatches: ['#1e1b4b', '#c6ff00', '#f8fafc'],
  },
  (page) => {
    const W = page.width
    return {
      background: '#0b0b12',
      gradient: { from: '#1e1b4b', to: '#020617', angle: 160 },
      nodes: [
        ellipse(page, { x: W - 900, y: -300, width: 1100, height: 1100, fill: '#c6ff00' }),
        text(page, {
          text: 'TALLER',
          x: 140,
          y: 380,
          width: 1300,
          fontSize: 360,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#f8fafc',
        }),
        text(page, {
          text: 'DE DISEÑO',
          x: 136,
          y: 780,
          width: 2200,
          fontSize: 260,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#c6ff00',
          stroke: '#0b0b12',
          strokeWidth: 2,
        }),
        text(page, {
          text: 'PARA NEGOCIOS REALES',
          x: 150,
          y: 1130,
          width: 1800,
          fontSize: 84,
          fontWeight: 700,
          letterSpacing: 6,
          fill: '#a5b4fc',
        }),
        text(page, {
          text: 'Aprendé a armar flyers, menús e historias que venden. Sin programas caros y sin depender de nadie.',
          x: 150,
          y: 1330,
          width: 2000,
          fontSize: 78,
          lineHeight: 1.25,
          fill: '#e2e8f0',
        }),
        text(page, {
          text: 'SÁBADO 20/12',
          x: 150,
          y: 1900,
          width: 1400,
          fontSize: 130,
          fontFamily: IMPACT,
          fill: '#f8fafc',
        }),
        text(page, {
          text: '10 A 13 HS · ONLINE EN VIVO',
          x: 150,
          y: 2070,
          width: 1800,
          fontSize: 66,
          fill: '#cbd5e1',
        }),
        text(page, {
          text: 'INCLUYE PLANTILLAS Y GRABACIÓN',
          x: 150,
          y: 2220,
          width: 1900,
          fontSize: 52,
          letterSpacing: 4,
          fill: '#a5b4fc',
        }),
        rect(page, { x: 0, y: 2950, width: W, height: 558, fill: '#c6ff00' }),
        text(page, {
          text: 'RESERVÁ TU LUGAR',
          x: 150,
          y: 3070,
          width: 1600,
          fontSize: 110,
          fontFamily: IMPACT,
          fill: '#0b0b12',
        }),
        text(page, {
          text: '@genag · cupos limitados',
          x: 154,
          y: 3250,
          width: 1600,
          fontSize: 62,
          fontWeight: 700,
          fill: '#1a2e05',
        }),
        text(page, {
          text: '04',
          x: 2050,
          y: 3020,
          width: 320,
          fontSize: 240,
          fontFamily: IMPACT,
          textAlign: 'right',
          fill: '#0b0b12',
          opacity: 0.85,
        }),
      ],
    }
  },
)

const sorteoSorteo = defineTemplate(
  {
    id: 'sorteo-historia',
    name: 'Sorteo · Historia',
    description: 'Historia con pasos para participar en un sorteo. Violeta, rosa y amarillo.',
    category: 'Historias',
    presetId: 'ig-story',
    swatches: ['#7c3aed', '#db2777', '#fde047'],
  },
  (page) => {
    const steps = [
      { number: '01', body: 'Seguinos en Instagram.' },
      { number: '02', body: 'Etiquetá a un amigo en los comentarios.' },
      { number: '03', body: 'Compartí esta historia en tu perfil.' },
    ]
    return {
      background: '#7c3aed',
      gradient: { from: '#4c1d95', to: '#db2777', angle: 160 },
      nodes: [
        ellipse(page, {
          x: 600,
          y: -240,
          width: 640,
          height: 640,
          fill: '#fde047',
          opacity: 0.9,
          animation: motion('pulse'),
        }),
        text(page, {
          text: 'SORTEO',
          x: 70,
          y: 240,
          width: 950,
          fontSize: 230,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#ffffff',
          stroke: '#fde047',
          strokeWidth: 3,
          animation: motion('pop', 0.1),
        }),
        text(page, {
          text: 'PARTICIPÁ',
          x: 74,
          y: 500,
          width: 900,
          fontSize: 150,
          fontFamily: IMPACT,
          fill: '#fde047',
          animation: motion('rise', 0.4),
        }),
        text(page, {
          text: 'Seguí estos 3 pasos y entrás por una ronda de diseño gratis.',
          x: 78,
          y: 680,
          width: 820,
          fontSize: 42,
          lineHeight: 1.25,
          fill: '#f5f3ff',
          animation: motion('fade', 0.75),
        }),
        ...steps.flatMap((step, index) => {
          const y = 830 + index * 250
          const delay = 1 + index * 0.3
          return [
            rect(page, {
              x: 78,
              y,
              width: 924,
              height: 200,
              radius: 36,
              fill: '#ffffff',
              opacity: 0.16,
              animation: motion('rise', delay),
            }),
            text(page, {
              text: step.number,
              x: 120,
              y: y + 48,
              width: 130,
              fontSize: 78,
              fontFamily: IMPACT,
              fill: '#fde047',
              animation: motion('fade', delay + 0.08),
            }),
            text(page, {
              text: step.body,
              x: 280,
              y: y + 54,
              width: 660,
              fontSize: 46,
              lineHeight: 1.2,
              fill: '#ffffff',
              animation: motion('fade', delay + 0.08),
            }),
          ]
        }),
        text(page, {
          text: 'RESULTADO 20/12',
          x: 84,
          y: 1660,
          width: 700,
          fontSize: 48,
          fontWeight: 700,
          letterSpacing: 4,
          fill: '#f5f3ff',
          animation: motion('fade', 2.1),
        }),
        text(page, {
          text: '@genag',
          x: 84,
          y: 1730,
          width: 400,
          fontSize: 40,
          fill: '#e9d5ff',
          animation: motion('fade', 2.25),
        }),
      ],
    }
  },
)

const deliveryBurger = defineTemplate(
  {
    id: 'delivery-burger',
    name: 'Delivery · Hamburguesa',
    description: 'Post de delivery con emoji grande, precio y botón de WhatsApp.',
    category: 'Gastronomía',
    presetId: 'ig-post',
    swatches: ['#052e16', '#c6ff00', '#f97316'],
  },
  (page) => ({
    background: '#052e16',
    gradient: { from: '#14532d', to: '#031a0d', angle: 150 },
    nodes: [
      ellipse(page, { x: -260, y: 520, width: 620, height: 620, fill: '#c6ff00', opacity: 0.18 }),
      text(page, {
        text: 'DELIVERY',
        x: 60,
        y: 90,
        width: 960,
        fontSize: 190,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#c6ff00',
      }),
      text(page, {
        text: 'DE HAMBURGUESAS',
        x: 66,
        y: 300,
        width: 900,
        fontSize: 90,
        fontFamily: IMPACT,
        fill: '#f8fafc',
      }),
      text(page, {
        text: '🍔',
        x: 560,
        y: 380,
        width: 470,
        height: 470,
        fontSize: 400,
        textAlign: 'center',
        fill: '#ffffff',
      }),
      text(page, {
        text: 'DOBLE CARNE',
        x: 66,
        y: 520,
        width: 540,
        fontSize: 58,
        fontWeight: 700,
        letterSpacing: 4,
        fill: '#f8fafc',
      }),
      text(page, {
        text: 'CHEDDAR',
        x: 66,
        y: 600,
        width: 540,
        fontSize: 58,
        fontWeight: 700,
        letterSpacing: 4,
        fill: '#f8fafc',
      }),
      text(page, {
        text: 'PAPAS',
        x: 66,
        y: 680,
        width: 540,
        fontSize: 58,
        fontWeight: 700,
        letterSpacing: 4,
        fill: '#f8fafc',
      }),
      text(page, {
        text: '$7.900',
        x: 66,
        y: 790,
        width: 620,
        fontSize: 150,
        fontFamily: IMPACT,
        fill: '#c6ff00',
      }),
      rect(page, { x: 0, y: 930, width: 1080, height: 150, fill: '#c6ff00' }),
      text(page, {
        text: 'PEDÍ POR WHATSAPP',
        x: 62,
        y: 966,
        width: 700,
        fontSize: 66,
        fontFamily: IMPACT,
        fill: '#052e16',
      }),
      text(page, {
        text: '11 5555 5555',
        x: 700,
        y: 972,
        width: 320,
        fontSize: 56,
        fontWeight: 700,
        textAlign: 'right',
        fill: '#052e16',
      }),
    ],
  }),
)

const citaStory = defineTemplate(
  {
    id: 'cita-story',
    name: 'Cita · Historia',
    description: 'Frase con resaltador lima. Minimalista, para tips o reflexiones.',
    category: 'Historias',
    presetId: 'ig-story',
    swatches: ['#fafaf9', '#18181b', '#c6ff00'],
  },
  (page) => ({
    background: '#fafaf9',
    nodes: [
      rect(page, {
        x: 84,
        y: 210,
        width: 236,
        height: 12,
        fill: '#18181b',
        animation: motion('slide'),
      }),
      text(page, {
        text: 'GENAG',
        x: 84,
        y: 250,
        width: 500,
        fontSize: 46,
        fontWeight: 700,
        letterSpacing: 10,
        fill: '#18181b',
        animation: motion('fade', 0.15),
      }),
      text(page, {
        text: '“El diseño no es',
        x: 80,
        y: 520,
        width: 960,
        fontSize: 88,
        fontFamily: SERIF,
        fontStyle: 'italic',
        lineHeight: 1.15,
        fill: '#18181b',
        animation: motion('rise', 0.35),
      }),
      text(page, {
        text: 'decoración: es la',
        x: 80,
        y: 638,
        width: 960,
        fontSize: 88,
        fontFamily: SERIF,
        fontStyle: 'italic',
        lineHeight: 1.15,
        fill: '#18181b',
        animation: motion('rise', 0.55),
      }),
      text(page, {
        text: 'primera impresión',
        x: 80,
        y: 756,
        width: 960,
        fontSize: 88,
        fontFamily: SERIF,
        fontStyle: 'italic',
        lineHeight: 1.15,
        fill: '#18181b',
        animation: motion('rise', 0.75),
      }),
      rect(page, {
        x: 76,
        y: 868,
        width: 660,
        height: 108,
        radius: 6,
        fill: '#c6ff00',
        rotation: -1.5,
        animation: motion('pop', 1.05),
      }),
      text(page, {
        text: 'de tu negocio.”',
        x: 80,
        y: 874,
        width: 960,
        fontSize: 88,
        fontFamily: SERIF,
        fontStyle: 'italic',
        lineHeight: 1.15,
        fill: '#18181b',
        animation: motion('fade', 1.2),
      }),
      text(page, {
        text: 'Diseño que vende · @genag',
        x: 84,
        y: 1540,
        width: 800,
        fontSize: 34,
        letterSpacing: 3,
        fill: '#71717a',
        animation: motion('fade', 1.55),
      }),
    ],
  }),
)

const genagMotion = defineTemplate(
  {
    id: 'reel-animado',
    name: 'Reel · Animado',
    description:
      'Historia animada lista para bajar como video: los textos entran de a uno y los botones laten.',
    category: 'Reels',
    presetId: 'video-9-16',
    swatches: ['#0b0b0d', '#c6ff00', '#7c5cff'],
  },
  (page) => {
    const W = page.width
    return {
      background: '#0b0b0d',
      gradient: { from: '#163000', to: '#0b0b0d', angle: 160 },
      nodes: [
        ellipse(page, {
          x: W - 380,
          y: 1500,
          width: 560,
          height: 560,
          fill: '#7c5cff',
          opacity: 0.35,
          animation: motion('float'),
        }),
        text(page, {
          text: 'TU',
          x: 70,
          y: 300,
          width: 960,
          fontSize: 260,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#f8fafc',
          animation: motion('pop', 0.1),
        }),
        text(page, {
          text: 'MARCA',
          x: 70,
          y: 560,
          width: 960,
          fontSize: 240,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#c6ff00',
          animation: motion('rise', 0.4),
        }),
        text(page, {
          text: 'EN MOVIMIENTO',
          x: 70,
          y: 830,
          width: 960,
          fontSize: 108,
          fontFamily: IMPACT,
          fill: '#f8fafc',
          animation: motion('slide', 0.7),
        }),
        text(page, {
          text: 'Diseños que se animan y se bajan como video, sin programas caros.',
          x: 76,
          y: 1020,
          width: 860,
          fontSize: 50,
          lineHeight: 1.25,
          fill: '#a1a1aa',
          animation: motion('fade', 1.1),
        }),
        rect(page, {
          x: 70,
          y: 1300,
          width: 660,
          height: 124,
          radius: 62,
          fill: '#c6ff00',
          animation: motion('zoom', 1.5),
        }),
        text(page, {
          text: 'PEDÍ TU VIDEO',
          x: 70,
          y: 1334,
          width: 660,
          height: 56,
          fontSize: 40,
          fontWeight: 700,
          textAlign: 'center',
          fill: '#0b0b0d',
          animation: motion('fade', 1.7),
        }),
        text(page, {
          text: 'genag.ar',
          x: 70,
          y: 1760,
          width: 600,
          fontSize: 42,
          fontWeight: 700,
          fill: '#c6ff00',
          animation: motion('float', 2.2),
        }),
      ],
    }
  },
)

const promoDosPorUno = defineTemplate(
  {
    id: 'promo-2x1',
    name: 'Promo 2×1',
    description: 'Dos por uno bien grande, ideal para cafés y promos de la mañana.',
    category: 'Promos',
    presetId: 'ig-post',
    swatches: ['#fff7ed', '#dc2626', '#111827'],
  },
  (page) => ({
    background: '#fff7ed',
    gradient: { from: '#ffedd5', to: '#fee2e2', angle: 135 },
    nodes: [
      ellipse(page, { x: 760, y: -180, width: 520, height: 520, fill: '#dc2626', opacity: 0.9 }),
      text(page, {
        text: '2×1',
        x: 56,
        y: 120,
        width: 760,
        fontSize: 300,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#dc2626',
      }),
      text(page, {
        text: 'EN CAFÉS',
        x: 62,
        y: 440,
        width: 900,
        fontSize: 120,
        fontFamily: IMPACT,
        fill: '#111827',
      }),
      text(page, {
        text: 'CAFÉ CON LECHE',
        x: 64,
        y: 575,
        width: 940,
        fontSize: 64,
        fontWeight: 700,
        letterSpacing: 4,
        fill: '#7c2d12',
      }),
      text(page, {
        text: 'Todos los días de 8 a 12 hs.',
        x: 64,
        y: 665,
        width: 900,
        fontSize: 44,
        fill: '#57534e',
      }),
      rect(page, { x: 64, y: 745, width: 952, height: 150, radius: 24, fill: '#111827' }),
      text(page, {
        text: 'Mostrá esta imagen y pedí tu 2×1',
        x: 96,
        y: 790,
        width: 888,
        height: 60,
        fontSize: 42,
        fontWeight: 700,
        textAlign: 'center',
        fill: '#ffffff',
      }),
      text(page, {
        text: 'Válido en el local mientras dure la promo.',
        x: 64,
        y: 935,
        width: 900,
        fontSize: 30,
        fill: '#78716c',
      }),
    ],
  }),
)

const turnosBelleza = defineTemplate(
  {
    id: 'turnos-belleza',
    name: 'Turnos · Belleza',
    description: 'Agenda de turnos con descuento de primera vez y botón de WhatsApp.',
    category: 'Eventos',
    presetId: 'ig-post',
    swatches: ['#fdf2f8', '#ec4899', '#831843'],
  },
  (page) => ({
    background: '#fdf2f8',
    gradient: { from: '#fce7f3', to: '#fff7ed', angle: 135 },
    nodes: [
      ellipse(page, { x: -180, y: 640, width: 520, height: 520, fill: '#f9a8d4', opacity: 0.55 }),
      text(page, {
        text: 'TURNOS',
        x: 64,
        y: 150,
        width: 900,
        fontSize: 72,
        fontWeight: 700,
        letterSpacing: 10,
        fill: '#9d174d',
      }),
      text(page, {
        text: 'Belleza',
        x: 60,
        y: 235,
        width: 960,
        fontSize: 190,
        fontFamily: SERIF,
        fontStyle: 'italic',
        lineHeight: 1,
        fill: '#831843',
      }),
      text(page, {
        text: 'Manicura · Pestañas · Cejas',
        x: 64,
        y: 455,
        width: 940,
        fontSize: 48,
        fill: '#500724',
      }),
      rect(page, { x: 64, y: 540, width: 220, height: 10, fill: '#ec4899' }),
      text(page, {
        text: 'Espacios de lunes a sábado.',
        x: 64,
        y: 585,
        width: 900,
        fontSize: 42,
        fill: '#701a3b',
      }),
      text(page, {
        text: 'Primera vez: 20 % off',
        x: 64,
        y: 650,
        width: 900,
        fontSize: 58,
        fontWeight: 700,
        fill: '#be185d',
      }),
      rect(page, { x: 64, y: 785, width: 760, height: 120, radius: 60, fill: '#831843' }),
      text(page, {
        text: 'Reservá por WhatsApp',
        x: 64,
        y: 820,
        width: 760,
        height: 56,
        fontSize: 42,
        fontWeight: 700,
        textAlign: 'center',
        fill: '#ffffff',
      }),
      text(page, {
        text: '11 5555 5555 · @belleza',
        x: 64,
        y: 955,
        width: 900,
        fontSize: 34,
        fill: '#9d174d',
      }),
    ],
  }),
)

const menuQr = defineTemplate(
  {
    id: 'menu-qr',
    name: 'Menú QR',
    description: 'Mesa con QR: dejás el recuadro y pegás tu código desde Insertar.',
    category: 'Gastronomía',
    presetId: 'ig-post',
    swatches: ['#111827', '#c6ff00', '#f8fafc'],
  },
  (page) => ({
    background: '#111827',
    gradient: { from: '#1f2937', to: '#030712', angle: 150 },
    nodes: [
      text(page, {
        text: 'MENÚ',
        x: 64,
        y: 110,
        width: 500,
        fontSize: 120,
        fontFamily: IMPACT,
        fill: '#f8fafc',
      }),
      text(page, {
        text: 'Escaneá el QR y pedí desde tu mesa.',
        x: 68,
        y: 255,
        width: 920,
        fontSize: 44,
        fill: '#cbd5e1',
      }),
      rect(page, {
        x: 290,
        y: 360,
        width: 500,
        height: 500,
        radius: 36,
        fill: '#ffffff',
        stroke: '#c6ff00',
        strokeWidth: 8,
      }),
      text(page, {
        text: 'TU QR',
        x: 290,
        y: 560,
        width: 500,
        fontSize: 92,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#111827',
      }),
      text(page, {
        text: 'Pegá tu código QR desde Insertar → QR',
        x: 140,
        y: 905,
        width: 800,
        fontSize: 34,
        textAlign: 'center',
        fill: '#c6ff00',
      }),
      rect(page, { x: 0, y: 980, width: 1080, height: 100, fill: '#c6ff00' }),
      text(page, {
        text: 'AHORACAFÉ',
        x: 64,
        y: 1010,
        width: 700,
        fontSize: 40,
        fontWeight: 700,
        fill: '#111827',
      }),
      text(page, {
        text: '@tu.local',
        x: 780,
        y: 1016,
        width: 236,
        fontSize: 32,
        textAlign: 'right',
        fill: '#111827',
      }),
    ],
  }),
)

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

const reclutamientoClan = defineTemplate(
  {
    id: 'clan-reclutamiento',
    name: 'Clan · Reclutamiento',
    description: 'Post oscuro con brillo violeta para buscar jugadores de clan.',
    category: 'Eventos',
    presetId: 'ig-post',
    swatches: ['#050816', '#7c5cff', '#c6ff00'],
  },
  (page) => ({
    background: '#050816',
    gradient: { from: '#0b1026', to: '#020208', angle: 160 },
    nodes: [
      ellipse(page, { x: 700, y: -200, width: 520, height: 520, fill: '#7c5cff', opacity: 0.5 }),
      ellipse(page, { x: -160, y: 640, width: 380, height: 380, fill: '#dc2626', opacity: 0.35 }),
      text(page, {
        text: 'NUEVO INGRESO',
        x: 64,
        y: 90,
        width: 700,
        fontSize: 40,
        fontWeight: 700,
        letterSpacing: 6,
        fill: '#a78bfa',
      }),
      text(page, {
        text: 'RECLUTAMOS',
        x: 58,
        y: 140,
        width: 980,
        fontSize: 165,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#f8fafc',
        stroke: '#7c5cff',
        strokeWidth: 3,
      }),
      text(page, {
        text: 'JUGADORES',
        x: 62,
        y: 330,
        width: 980,
        fontSize: 165,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#c6ff00',
        shadow: { color: '#c6ff00', blur: 26, offsetX: 0, offsetY: 0 },
      }),
      text(page, {
        text: 'Rango Diamante para arriba',
        x: 64,
        y: 525,
        width: 940,
        fontSize: 52,
        fill: '#cbd5e1',
      }),
      rect(page, { x: 64, y: 600, width: 952, height: 260, radius: 24, fill: '#ffffff', opacity: 0.12 }),
      text(page, {
        text: 'REQUISITOS',
        x: 96,
        y: 632,
        width: 600,
        fontSize: 36,
        fontWeight: 700,
        letterSpacing: 4,
        fill: '#fde047',
      }),
      text(page, { text: '· Micrófono activo', x: 96, y: 692, width: 700, fontSize: 38, fill: '#f8fafc' }),
      text(page, { text: '· 2 guerras por semana', x: 96, y: 742, width: 760, fontSize: 38, fill: '#f8fafc' }),
      text(page, { text: '· Respeto en el chat', x: 96, y: 792, width: 700, fontSize: 38, fill: '#f8fafc' }),
      rect(page, { x: 0, y: 930, width: 1080, height: 150, fill: '#c6ff00' }),
      text(page, {
        text: 'POSTULATE POR DM',
        x: 64,
        y: 972,
        width: 640,
        fontSize: 56,
        fontFamily: IMPACT,
        fill: '#050816',
      }),
      text(page, {
        text: '@tuclan',
        x: 700,
        y: 984,
        width: 316,
        fontSize: 40,
        fontWeight: 700,
        textAlign: 'right',
        fill: '#1a2e05',
      }),
    ],
  }),
)

const vsHistoria = defineTemplate(
  {
    id: 'vs-historia',
    name: 'VS · Duelo',
    description: 'Historia de enfrentamiento entre dos clanes, con VS central.',
    category: 'Historias',
    presetId: 'ig-story',
    swatches: ['#0a0618', '#f43f5e', '#38bdf8'],
  },
  (page) => ({
    background: '#0a0618',
    gradient: { from: '#581c87', to: '#0c4a6e', angle: 90 },
    nodes: [
      ellipse(page, { x: 340, y: 760, width: 400, height: 400, fill: '#f43f5e', opacity: 0.35 }),
      text(page, {
        text: 'HOY 20 HS',
        x: 0,
        y: 180,
        width: 1080,
        fontSize: 44,
        fontWeight: 700,
        letterSpacing: 4,
        textAlign: 'center',
        fill: '#fde047',
      }),
      text(page, {
        text: 'CLAN UNO',
        x: 40,
        y: 300,
        width: 1000,
        fontSize: 120,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#ffffff',
      }),
      ellipse(page, { x: 390, y: 810, width: 300, height: 300, fill: '#f43f5e' }),
      text(page, {
        text: 'VS',
        x: 390,
        y: 895,
        width: 300,
        fontSize: 110,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#ffffff',
      }),
      text(page, {
        text: 'CLAN DOS',
        x: 40,
        y: 1250,
        width: 1000,
        fontSize: 120,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#7dd3fc',
      }),
      text(page, {
        text: 'Partido de ida · 5v5',
        x: 90,
        y: 1435,
        width: 900,
        fontSize: 48,
        textAlign: 'center',
        fill: '#e2e8f0',
      }),
      text(page, {
        text: 'Transmisión en vivo del clan',
        x: 90,
        y: 1505,
        width: 900,
        fontSize: 36,
        textAlign: 'center',
        fill: '#94a3b8',
      }),
      text(page, {
        text: '@clanes · No te lo pierdas',
        x: 90,
        y: 1760,
        width: 900,
        fontSize: 34,
        textAlign: 'center',
        fill: '#cbd5e1',
      }),
    ],
  }),
)

const logroNivel = defineTemplate(
  {
    id: 'logro-nivel',
    name: 'Logro · Nivel',
    description: 'Placa de logro gamer con barra de XP y rango nuevo.',
    category: 'Eventos',
    presetId: 'ig-post',
    swatches: ['#071018', '#c6ff00', '#4ade80'],
  },
  (page) => ({
    background: '#071018',
    gradient: { from: '#052e16', to: '#020617', angle: 150 },
    nodes: [
      ellipse(page, { x: 820, y: -160, width: 420, height: 420, fill: '#22c55e', opacity: 0.25 }),
      ellipse(page, { x: -140, y: 700, width: 360, height: 360, fill: '#c6ff00', opacity: 0.14 }),
      text(page, {
        text: 'NUEVO LOGRO',
        x: 0,
        y: 120,
        width: 1080,
        fontSize: 48,
        fontWeight: 700,
        letterSpacing: 6,
        textAlign: 'center',
        fill: '#4ade80',
      }),
      text(page, {
        text: 'NIVEL 50',
        x: 40,
        y: 195,
        width: 1000,
        fontSize: 200,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        textAlign: 'center',
        fill: '#c6ff00',
        shadow: { color: '#c6ff00', blur: 30, offsetX: 0, offsetY: 0 },
      }),
      text(page, {
        text: 'Desbloqueaste el rango Leyenda',
        x: 90,
        y: 455,
        width: 900,
        fontSize: 52,
        textAlign: 'center',
        fill: '#e2e8f0',
      }),
      rect(page, { x: 140, y: 565, width: 800, height: 36, radius: 18, fill: '#ffffff', opacity: 0.18 }),
      rect(page, { x: 140, y: 565, width: 640, height: 36, radius: 18, fill: '#c6ff00' }),
      text(page, {
        text: 'XP 8.000 / 10.000',
        x: 90,
        y: 625,
        width: 900,
        fontSize: 36,
        textAlign: 'center',
        fill: '#94a3b8',
      }),
      text(page, {
        text: 'Seguí subiendo, crack.',
        x: 90,
        y: 765,
        width: 900,
        fontSize: 44,
        textAlign: 'center',
        fill: '#f8fafc',
      }),
      rect(page, { x: 290, y: 860, width: 500, height: 110, radius: 55, fill: '#c6ff00' }),
      text(page, {
        text: 'A SEGUIR JUGANDO',
        x: 290,
        y: 894,
        width: 500,
        height: 52,
        fontSize: 36,
        fontWeight: 700,
        textAlign: 'center',
        fill: '#052e16',
      }),
      text(page, {
        text: '@tuclan',
        x: 90,
        y: 1015,
        width: 900,
        fontSize: 28,
        textAlign: 'center',
        fill: '#64748b',
      }),
    ],
  }),
)

const torneoInscripciones = defineTemplate(
  {
    id: 'torneo-inscripciones',
    name: 'Torneo · Inscripciones',
    description: 'Flyer A4 de torneo entre clanes con pozo acumulado y fecha.',
    category: 'Eventos',
    presetId: 'flyer-a4',
    swatches: ['#050816', '#7c5cff', '#c6ff00'],
  },
  (page) => ({
    background: '#050816',
    gradient: { from: '#1e1b4b', to: '#020617', angle: 160 },
    nodes: [
      ellipse(page, { x: 1750, y: -300, width: 1000, height: 1000, fill: '#7c5cff', opacity: 0.35 }),
      text(page, {
        text: 'TORNEO',
        x: 140,
        y: 350,
        width: 2200,
        fontSize: 380,
        fontFamily: IMPACT,
        lineHeight: 0.9,
        fill: '#f8fafc',
        stroke: '#7c5cff',
        strokeWidth: 6,
      }),
      text(page, {
        text: 'ENTRE CLANES',
        x: 146,
        y: 800,
        width: 2200,
        fontSize: 170,
        fontFamily: IMPACT,
        fill: '#c6ff00',
        shadow: { color: '#c6ff00', blur: 24, offsetX: 0, offsetY: 0 },
      }),
      text(page, {
        text: 'Premio en diamantes y pase de temporada',
        x: 150,
        y: 1060,
        width: 2100,
        fontSize: 84,
        fill: '#cbd5e1',
      }),
      rect(page, { x: 150, y: 1260, width: 2180, height: 520, radius: 32, fill: '#ffffff', opacity: 0.1 }),
      text(page, {
        text: 'MODALIDAD',
        x: 220,
        y: 1320,
        width: 900,
        fontSize: 56,
        fontWeight: 700,
        letterSpacing: 6,
        fill: '#fde047',
      }),
      text(page, {
        text: '5v5 · Eliminación simple',
        x: 220,
        y: 1420,
        width: 1800,
        fontSize: 72,
        fill: '#ffffff',
      }),
      text(page, {
        text: 'Inscripciones abiertas hasta el viernes',
        x: 220,
        y: 1545,
        width: 2000,
        fontSize: 60,
        fill: '#cbd5e1',
      }),
      text(page, {
        text: 'POZO ACUMULADO',
        x: 150,
        y: 1950,
        width: 1200,
        fontSize: 64,
        fontWeight: 700,
        letterSpacing: 6,
        fill: '#a78bfa',
      }),
      text(page, {
        text: '$10.000',
        x: 146,
        y: 2040,
        width: 1600,
        fontSize: 260,
        fontFamily: IMPACT,
        fill: '#fde047',
      }),
      text(page, {
        text: 'Sábado 27/12 · 19 HS · Servidor oficial',
        x: 150,
        y: 2400,
        width: 2100,
        fontSize: 72,
        fill: '#e2e8f0',
      }),
      rect(page, { x: 0, y: 2950, width: page.width, height: 558, fill: '#c6ff00' }),
      text(page, {
        text: 'INSCRIBÍ A TU CLAN',
        x: 150,
        y: 3070,
        width: 1900,
        fontSize: 120,
        fontFamily: IMPACT,
        fill: '#050816',
      }),
      text(page, {
        text: '@tuclan · Cupos limitados',
        x: 154,
        y: 3260,
        width: 1600,
        fontSize: 62,
        fontWeight: 700,
        fill: '#1a2e05',
      }),
    ],
  }),
)

const estrenoVideo = defineTemplate(
  {
    id: 'estreno-video',
    name: 'Estreno · Video nuevo',
    description: 'Historia de estreno con botón de play y llamado a activar la campanita.',
    category: 'Reels',
    presetId: 'video-9-16',
    swatches: ['#0b0518', '#c026d3', '#c6ff00'],
  },
  (page) => ({
    background: '#0b0518',
    gradient: { from: '#312e81', to: '#020617', angle: 160 },
    nodes: [
      ellipse(page, { x: 700, y: -220, width: 560, height: 560, fill: '#c026d3', opacity: 0.35 }),
      text(page, {
        text: 'NUEVO VIDEO',
        x: 0,
        y: 220,
        width: 1080,
        fontSize: 52,
        fontWeight: 700,
        letterSpacing: 8,
        textAlign: 'center',
        fill: '#f0abfc',
      }),
      text(page, {
        text: 'ESTRENO',
        x: 0,
        y: 300,
        width: 1080,
        fontSize: 190,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#ffffff',
      }),
      ellipse(page, { x: 340, y: 620, width: 400, height: 400, fill: '#c026d3' }),
      text(page, {
        text: 'PLAY',
        x: 340,
        y: 792,
        width: 400,
        fontSize: 64,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#ffffff',
      }),
      text(page, {
        text: 'Montaje de highlights',
        x: 90,
        y: 1125,
        width: 900,
        fontSize: 64,
        textAlign: 'center',
        fill: '#f8fafc',
      }),
      text(page, {
        text: 'Con los mejores momentos del mes',
        x: 110,
        y: 1215,
        width: 860,
        fontSize: 42,
        textAlign: 'center',
        fill: '#cbd5e1',
      }),
      rect(page, { x: 190, y: 1400, width: 700, height: 120, radius: 60, fill: '#c6ff00' }),
      text(page, {
        text: 'ACTIVÁ LA CAMPANITA',
        x: 190,
        y: 1438,
        width: 700,
        height: 52,
        fontSize: 44,
        fontWeight: 700,
        textAlign: 'center',
        fill: '#0b0518',
      }),
      text(page, {
        text: 'Hoy 18 hs en el canal',
        x: 90,
        y: 1620,
        width: 900,
        fontSize: 40,
        textAlign: 'center',
        fill: '#94a3b8',
      }),
    ],
  }),
)

const topJugadores = defineTemplate(
  {
    id: 'top-jugadores',
    name: 'Rank · Top jugadores',
    description: 'Tabla de posiciones semanal con los 5 mejores del clan.',
    category: 'Eventos',
    presetId: 'ig-post',
    swatches: ['#020617', '#082f49', '#c6ff00'],
  },
  (page) => {
    const rows = ['Capitán Uno', 'La Bruja', 'SniperMax', 'TanqueSur', 'NoScopeNico']
    return {
      background: '#020617',
      gradient: { from: '#082f49', to: '#020617', angle: 150 },
      nodes: [
        text(page, {
          text: 'TOP JUGADORES',
          x: 40,
          y: 105,
          width: 1000,
          fontSize: 118,
          fontFamily: IMPACT,
          textAlign: 'center',
          fill: '#f8fafc',
        }),
        text(page, {
          text: 'De la semana',
          x: 90,
          y: 265,
          width: 900,
          fontSize: 48,
          textAlign: 'center',
          fill: '#7dd3fc',
        }),
        ...rows.flatMap((name, index) => {
          const y = 360 + index * 170
          return [
            rect(page, {
              x: 90,
              y,
              width: 900,
              height: 140,
              radius: 20,
              fill: '#ffffff',
              opacity: index === 0 ? 0.22 : 0.1,
            }),
            text(page, {
              text: `#${index + 1}`,
              x: 130,
              y: y + 36,
              width: 110,
              fontSize: 64,
              fontFamily: IMPACT,
              fill: index === 0 ? '#fde047' : '#94a3b8',
            }),
            text(page, {
              text: name,
              x: 270,
              y: y + 42,
              width: 500,
              fontSize: 52,
              fontWeight: 700,
              fill: '#f8fafc',
            }),
            text(page, {
              text: `${(5 - index) * 2500} pts`,
              x: 650,
              y: y + 48,
              width: 292,
              fontSize: 44,
              textAlign: 'right',
              fill: '#c6ff00',
            }),
          ]
        }),
        text(page, {
          text: '¿Podés superarlos? Subí tu nivel esta semana.',
          x: 90,
          y: 1265,
          width: 900,
          fontSize: 34,
          textAlign: 'center',
          fill: '#cbd5e1',
        }),
      ],
    }
  },
)

const victoriaHistoria = defineTemplate(
  {
    id: 'victoria-historia',
    name: 'Victoria · Partido ganado',
    description: 'Historia animada de victoria con marcador final y MVP.',
    category: 'Reels',
    presetId: 'video-9-16',
    swatches: ['#04120b', '#22c55e', '#c6ff00'],
  },
  (page) => ({
    background: '#04120b',
    gradient: { from: '#14532d', to: '#020617', angle: 160 },
    nodes: [
      ellipse(page, {
        x: 240,
        y: 700,
        width: 600,
        height: 600,
        fill: '#22c55e',
        opacity: 0.25,
        animation: motion('pulse'),
      }),
      text(page, {
        text: 'VICTORIA',
        x: 0,
        y: 320,
        width: 1080,
        fontSize: 210,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#c6ff00',
        shadow: { color: '#c6ff00', blur: 30, offsetX: 0, offsetY: 0 },
        animation: motion('pop', 0.1),
      }),
      text(page, {
        text: 'Partido ganado',
        x: 90,
        y: 565,
        width: 900,
        fontSize: 56,
        textAlign: 'center',
        fill: '#f8fafc',
        animation: motion('fade', 0.5),
      }),
      text(page, {
        text: '13',
        x: 140,
        y: 760,
        width: 300,
        fontSize: 170,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#ffffff',
        animation: motion('pop', 0.8),
      }),
      text(page, {
        text: '—',
        x: 440,
        y: 800,
        width: 200,
        fontSize: 120,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#94a3b8',
        animation: motion('fade', 0.9),
      }),
      text(page, {
        text: '7',
        x: 640,
        y: 760,
        width: 300,
        fontSize: 170,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#7dd3fc',
        animation: motion('pop', 0.8),
      }),
      text(page, {
        text: 'MVP: Capitán Uno',
        x: 90,
        y: 1030,
        width: 900,
        fontSize: 52,
        textAlign: 'center',
        fill: '#fde047',
        animation: motion('fade', 1.2),
      }),
      text(page, {
        text: 'Buena partida a ambos clanes',
        x: 90,
        y: 1110,
        width: 900,
        fontSize: 42,
        textAlign: 'center',
        fill: '#cbd5e1',
        animation: motion('fade', 1.35),
      }),
      rect(page, {
        x: 240,
        y: 1300,
        width: 600,
        height: 120,
        radius: 60,
        fill: '#22c55e',
        animation: motion('zoom', 1.6),
      }),
      text(page, {
        text: 'A SEGUIR ENTRENANDO',
        x: 240,
        y: 1336,
        width: 600,
        height: 52,
        fontSize: 40,
        fontWeight: 700,
        textAlign: 'center',
        fill: '#04120b',
        animation: motion('fade', 1.75),
      }),
      text(page, {
        text: '@tuclan',
        x: 90,
        y: 1700,
        width: 900,
        fontSize: 34,
        textAlign: 'center',
        fill: '#64748b',
        animation: motion('fade', 2),
      }),
    ],
  }),
)

const enVivoHistoria = defineTemplate(
  {
    id: 'en-vivo-historia',
    name: 'En vivo · Transmisión',
    description: 'Historia animada avisando que el clan está transmitiendo en vivo.',
    category: 'Historias',
    presetId: 'ig-story',
    swatches: ['#12040a', '#dc2626', '#f43f5e'],
  },
  (page) => ({
    background: '#12040a',
    gradient: { from: '#881337', to: '#0b0614', angle: 160 },
    nodes: [
      rect(page, {
        x: 340,
        y: 180,
        width: 400,
        height: 90,
        radius: 45,
        fill: '#dc2626',
        animation: motion('pop', 0.1),
      }),
      ellipse(page, {
        x: 385,
        y: 213,
        width: 24,
        height: 24,
        fill: '#ffffff',
        animation: motion('pulse'),
      }),
      text(page, {
        text: 'EN VIVO',
        x: 425,
        y: 205,
        width: 260,
        fontSize: 44,
        fontWeight: 700,
        fill: '#ffffff',
        animation: motion('fade', 0.25),
      }),
      text(page, {
        text: 'TRANSMISIÓN',
        x: 0,
        y: 340,
        width: 1080,
        fontSize: 120,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#ffffff',
        animation: motion('rise', 0.4),
      }),
      text(page, {
        text: 'Gameplay en directo',
        x: 90,
        y: 505,
        width: 900,
        fontSize: 54,
        textAlign: 'center',
        fill: '#fecdd3',
        animation: motion('fade', 0.7),
      }),
      ellipse(page, {
        x: 340,
        y: 700,
        width: 400,
        height: 400,
        fill: '#f43f5e',
        animation: motion('pop', 1),
      }),
      text(page, {
        text: 'PLAY',
        x: 340,
        y: 872,
        width: 400,
        fontSize: 64,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#ffffff',
        animation: motion('fade', 1.15),
      }),
      text(page, {
        text: '2,4 mil mirando ahora',
        x: 90,
        y: 1200,
        width: 900,
        fontSize: 44,
        textAlign: 'center',
        fill: '#fda4af',
        animation: motion('fade', 1.4),
      }),
      text(page, {
        text: 'Sumate al chat y pedí tu partida',
        x: 90,
        y: 1290,
        width: 900,
        fontSize: 40,
        textAlign: 'center',
        fill: '#cbd5e1',
        animation: motion('fade', 1.55),
      }),
      text(page, {
        text: 'Todos los días 19 hs',
        x: 90,
        y: 1650,
        width: 900,
        fontSize: 38,
        textAlign: 'center',
        fill: '#94a3b8',
        animation: motion('fade', 1.8),
      }),
    ],
  }),
)

const nuevoMapa = defineTemplate(
  {
    id: 'nuevo-mapa',
    name: 'Nuevo mapa · Lanzamiento',
    description: 'Post de lanzamiento de mapa con marco listo para tu captura.',
    category: 'Promos',
    presetId: 'ig-post',
    swatches: ['#02141f', '#22d3ee', '#c6ff00'],
  },
  (page) => ({
    background: '#02141f',
    gradient: { from: '#083344', to: '#020617', angle: 150 },
    nodes: [
      text(page, {
        text: 'NUEVO MAPA',
        x: 40,
        y: 105,
        width: 1000,
        fontSize: 150,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#ffffff',
        stroke: '#22d3ee',
        strokeWidth: 3,
        animation: motion('pop', 0.1),
      }),
      text(page, {
        text: 'Zona Neón ya disponible',
        x: 90,
        y: 295,
        width: 900,
        fontSize: 54,
        textAlign: 'center',
        fill: '#a5f3fc',
        animation: motion('fade', 0.5),
      }),
      rect(page, {
        x: 140,
        y: 400,
        width: 800,
        height: 320,
        radius: 24,
        fill: '#0ea5e9',
        opacity: 0.22,
        stroke: '#22d3ee',
        strokeWidth: 4,
        animation: motion('zoom', 0.8),
      }),
      text(page, {
        text: 'TU MAPA ACÁ',
        x: 140,
        y: 525,
        width: 800,
        fontSize: 64,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#a5f3fc',
        animation: motion('fade', 1),
      }),
      text(page, {
        text: '· Nuevas rutas secretas',
        x: 180,
        y: 765,
        width: 720,
        fontSize: 42,
        fill: '#e2e8f0',
        animation: motion('fade', 1.2),
      }),
      text(page, {
        text: '· Zonas de loot mejoradas',
        x: 180,
        y: 835,
        width: 760,
        fontSize: 42,
        fill: '#e2e8f0',
        animation: motion('fade', 1.35),
      }),
      text(page, {
        text: '· Modo nocturno',
        x: 180,
        y: 905,
        width: 600,
        fontSize: 42,
        fill: '#e2e8f0',
        animation: motion('fade', 1.5),
      }),
      rect(page, {
        x: 0,
        y: 980,
        width: 1080,
        height: 100,
        fill: '#c6ff00',
        animation: motion('zoom', 1.7),
      }),
      text(page, {
        text: 'JUGALO AHORA',
        x: 0,
        y: 1010,
        width: 1080,
        height: 52,
        fontSize: 48,
        fontFamily: IMPACT,
        textAlign: 'center',
        fill: '#02141f',
        animation: motion('fade', 1.85),
      }),
    ],
  }),
)

export const TEMPLATES: Template[] = [
  genagPost,
  genagNeon,
  promoEfectivo,
  tallerDiseno,
  ofertaFlash,
  promoDosPorUno,
  menuDelDia,
  menuQr,
  deliveryBurger,
  invitacion,
  recital,
  turnosBelleza,
  historiaTips,
  sorteoSorteo,
  citaStory,
  tarjetaGenag,
  reelHook,
  reelCierre,
  cumpleCollage,
  aniversarioClan,
  colaboracionClan,
  reclutamientoClan,
  vsHistoria,
  logroNivel,
  torneoInscripciones,
  estrenoVideo,
  topJugadores,
  victoriaHistoria,
  enVivoHistoria,
  nuevoMapa,
  ...BIBLIOTECA_TEMPLATES,
  ...NATIVO_TEMPLATES,
  genagMotion,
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
