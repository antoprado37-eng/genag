import { createDocument, createEllipseNode, createRectNode, createTextNode } from './document/factory'
import type {
  DesignDocument,
  Page,
  PageGradient,
  RectNode,
  SceneNode,
  TextNode,
} from './document/schema'
import { DEFAULT_PRESET, PRESETS, type Preset } from './formats'

const IMPACT = 'Impact, "Arial Black", sans-serif'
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
  build: () => DesignDocument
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
  fill?: string
  opacity?: number
  rotation?: number
  height?: number
  stroke?: string
  strokeWidth?: number
  shadow?: TextNode['shadow']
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
}

type Layout = (page: Page) => {
  background: string
  gradient?: PageGradient
  nodes: SceneNode[]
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
      }),
      text(page, {
        text: 'para que tu negocio venda más en Instagram',
        x: 92,
        y: 340,
        width: 850,
        fontSize: 46,
        fill: '#52525b',
      }),
    ]

    tips.forEach((tip, index) => {
      const y = 520 + index * 340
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
        }),
        text(page, {
          text: tip.number,
          x: 130,
          y: y + 46,
          width: 120,
          fontSize: 58,
          fontFamily: IMPACT,
          fill: '#7c5cff',
        }),
        text(page, {
          text: tip.title,
          x: 280,
          y: y + 62,
          width: 650,
          fontSize: 44,
          fontWeight: 700,
          fill: '#18181b',
        }),
        text(page, {
          text: tip.body,
          x: 280,
          y: y + 130,
          width: 640,
          fontSize: 32,
          fill: '#71717a',
        }),
      )
    })

    nodes.push(
      rect(page, { x: 90, y: 1640, width: 900, height: 120, radius: 60, fill: '#18181b' }),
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
        ellipse(page, { x: W - 320, y: 60, width: 260, height: 260, fill: '#7c5cff' }),
        text(page, {
          text: 'ESTO',
          x: 70,
          y: 220,
          width: 960,
          fontSize: 240,
          fontFamily: IMPACT,
          lineHeight: 0.9,
          fill: '#fafafa',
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
        }),
        text(page, {
          text: 'El error que casi todos cometen al diseñar su primer flyer.',
          x: 80,
          y: 1060,
          width: 900,
          fontSize: 52,
          fill: '#d4d4d8',
        }),
        rect(page, { x: 80, y: 1500, width: 640, height: 112, radius: 56, fill: '#c6ff00' }),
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
        ellipse(page, { x: W - 420, y: 1220, width: 620, height: 620, fill: '#c6ff00' }),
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
        }),
        text(page, {
          text: 'Guardá este reel y compartilo con alguien que diseña.',
          x: 76,
          y: 1360,
          width: 820,
          fontSize: 48,
          fill: '#d4d4d8',
        }),
        rect(page, { x: 70, y: 1620, width: 780, height: 110, radius: 55, fill: '#c6ff00' }),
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
        }),
        text(page, {
          text: '© genag.ar',
          x: 76,
          y: 1800,
          width: 400,
          fontSize: 28,
          fill: '#71717a',
        }),
      ],
    }
  },
)

export const TEMPLATES: Template[] = [
  genagPost,
  genagNeon,
  ofertaFlash,
  menuDelDia,
  invitacion,
  recital,
  historiaTips,
  tarjetaGenag,
  reelHook,
  reelCierre,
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
