import { PRESETS } from '../formats'
import { MOTION_PRESETS } from '../editor/motion'
import {
  COLOR_FILTERS,
  colorMatches,
  foldText,
  loadPackItems,
  themeOf,
  type PackItem,
} from '../packs'
import { matchRecipe, type DesignRecipe } from './recipes'

/**
 * GENAG IA — contexto que se le da al modelo (Fase A de calidad visual).
 *
 * Regla de oro: el modelo solo puede elegir entre assets y opciones de
 * estas listas. Nunca inventa URLs: el planner pasa `allowedAssets`
 * (las URLs de esta lista) a `compileDesign` como whitelist dura.
 *
 * Fase A: la búsqueda separa el pedido en palabras (con sinónimos),
 * puntúa cada recurso y arma una selección **equilibrada por tipo**
 * (fondos, elementos, marcos y texturas) con diversidad de subtemas,
 * en vez de cortar los primeros N del índice. Los fondos curados de
 * las plantillas existentes tienen lugares garantizados.
 */

export type PlannerAssetKind = 'fondo' | 'elemento' | 'marco' | 'textura' | 'mascara'

export type AssetOrientation = 'horizontal' | 'vertical' | 'cuadrada'

export type PlannerAsset = {
  url: string
  name: string
  folder: string
  pack?: string
  theme: string
  /** Rol del recurso en el diseño. Opcional por compatibilidad. */
  kind?: PlannerAssetKind
  /** Grupo de color/estilo detectado por nombre (ej. "Neon", "Fuego"). */
  style?: string
  /** Medidas reales del encabezado del archivo (Etapa 2). */
  width?: number
  height?: number
  orientation?: AssetOrientation
  /** PNG con fondo transparente (canal alfa/tRNS en el encabezado). */
  alpha?: boolean
  /** Etapa 6A: color promedio medido y luminancia relativa 0..1 (0 oscuro). */
  avg?: [number, number, number]
  luminance?: number
  /** Etapa 6A: caja del sujeto visible como fracción del lienzo. */
  bbox?: [number, number, number, number]
}

/** Orientación según medidas reales; las proporciones cercanas entran como cuadrada. */
export function orientationOf(width?: number, height?: number): AssetOrientation | undefined {
  if (!width || !height || width <= 0 || height <= 0) return undefined
  if (width > height * 1.15) return 'horizontal'
  if (height > width * 1.15) return 'vertical'
  return 'cuadrada'
}

/**
 * Orientación deseada para el formato: el pedido manda (historia,
 * miniatura…) y si no, la proporción del preset de contexto.
 */
export function desiredOrientationFor(
  query: string,
  presetWidth: number,
  presetHeight: number,
): AssetOrientation {
  const folded = foldText(query)
  if (
    folded.includes('vertical') ||
    folded.includes('historia') ||
    folded.includes('story') ||
    folded.includes('reel') ||
    folded.includes('9:16')
  ) {
    return 'vertical'
  }
  if (
    folded.includes('horizontal') ||
    folded.includes('youtube') ||
    folded.includes('miniatura') ||
    folded.includes('banner') ||
    folded.includes('facebook') ||
    folded.includes('16:9')
  ) {
    return 'horizontal'
  }
  return orientationOf(presetWidth, presetHeight) ?? 'cuadrada'
}

/** Luminancia relativa WCAG (0 negro, 1 blanco) desde el color promedio medido. */
export function luminanceOf(avg?: readonly [number, number, number]): number | undefined {
  if (!avg) return undefined
  const channel = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(avg[0]) + 0.7152 * channel(avg[1]) + 0.0722 * channel(avg[2])
}

/** Orientación del sujeto (bbox) si existe; si no, la del lienzo completo. */
export function subjectOrientationOf(item: PackItem): AssetOrientation | undefined {
  if (item.bbox && item.width && item.height) {
    const w = (item.bbox[2] - item.bbox[0]) * item.width
    const h = (item.bbox[3] - item.bbox[1]) * item.height
    if (w > 0 && h > 0) return orientationOf(w, h)
  }
  return orientationOf(item.width, item.height)
}

/** Tono pedido en el texto (fondo oscuro/claro) para ordenar fondos por luminancia real. */
export function desiredToneFor(query: string): 'oscuro' | 'claro' | undefined {
  const folded = foldText(query)
  if (
    folded.includes('oscur') ||
    folded.includes('negro') ||
    folded.includes('noche') ||
    folded.includes('dark')
  ) {
    return 'oscuro'
  }
  if (
    folded.includes('clar') ||
    folded.includes('blanco') ||
    folded.includes('blanca') ||
    folded.includes('delicad') ||
    folded.includes('pastel')
  ) {
    return 'claro'
  }
  return undefined
}

export type PlannerContextData = {
  presetId: string
  presetLabel: string
  presetWidth: number
  presetHeight: number
  assets: PlannerAsset[]
  animationIds: string[]
  fontRoles: Array<{ role: string; font: string }>
  /** Etapa 4B: receta por categoría que matchea el pedido, si hay. */
  recipe?: DesignRecipe
}

const FONT_ROLES = [
  { role: 'display', font: 'Anton (títulos fuertes)' },
  { role: 'condensed', font: 'Bebas Neue (subtítulos, píldoras, etiquetas)' },
  { role: 'sans', font: 'Montserrat (general)' },
  { role: 'serif', font: 'Georgia (elegante)' },
  { role: 'mono', font: 'Courier New (listados/enfoque técnico)' },
  { role: 'elegant', font: 'Playfair (editorial e invitaciones, peso 400)' },
  { role: 'script', font: 'Caveat (manuscrito/acento, peso 400)' },
]

const DEFAULT_MAX_ASSETS = 48
const HARD_MAX_ASSETS = 60

/**
 * Fondos curados: los mismos que ya usan las plantillas profesionales
 * (`FONDOS` en `templates.ts`), verificados contra el manifiesto.
 * Tienen lugares garantizados en la selección de fondos.
 */
export const CURATED_FONDOS: Array<{ url: string; tags: string[] }> = [
  { url: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg', tags: ['gamer', 'cyberpunk', 'futurista', 'neon', 'oscuro'] },
  { url: 'packs/fondos/gamer-fondos/01_Fuego_y_lava/001_Fuego_y_lava_01.jpg', tags: ['gamer', 'fuego', 'lava', 'rojo', 'torneo', 'deporte'] },
  { url: 'packs/fondos/gamer-fondos/10_Galaxias/091_Galaxias_01.jpg', tags: ['gamer', 'galaxia', 'espacio', 'estrellas'] },
  { url: 'packs/fondos/gamer-fondos/06_Graffiti/051_Graffiti_01.jpg', tags: ['gamer', 'graffiti', 'urbano', 'calle'] },
  { url: 'packs/fondos/gamer-fondos/05_Esports_oro/041_Esports_oro_01.jpg', tags: ['gamer', 'esports', 'oro', 'deporte', 'torneo'] },
  { url: 'packs/fondos/fondos-100/01_Geometricos/001_original.jpg', tags: ['geometrico', 'patron', 'moderno', 'fondo'] },
  { url: 'packs/fondos/fondos-100/04_Marmol_y_minerales/031_original.jpg', tags: ['marmol', 'lujo', 'elegante', 'oscuro', 'menu'] },
  { url: 'packs/fondos/fondos-100/08_Lujo_y_metal/071_original.jpg', tags: ['lujo', 'metal', 'dorado', 'elegante'] },
  { url: 'packs/fondos/coquette-estampados/Originales_aprobados/001_fondo_kawaii_de_lazos_y_corazones_pastel.jpg', tags: ['coquette', 'rosa', 'pastel', 'delicado', 'corazones', 'cumpleanos', 'bebe'] },
  { url: 'packs/fondos/fondos-delicados/04_acuarelas/031_acuarelas.jpg', tags: ['acuarela', 'delicado', 'suave', 'pastel'] },
  { url: 'packs/fondos/fondos-delicados/02_botanicos/011_botanicos.jpg', tags: ['botanico', 'flores', 'verde', 'naturaleza', 'boda'] },
  { url: 'packs/fondos/fondos-delicados/10_florales/091_florales.jpg', tags: ['floral', 'flores', 'delicado', 'boda', 'invitacion'] },
  { url: 'packs/fondos/fondos-delicados/07_corazones/061_corazones.jpg', tags: ['corazones', 'amor', 'rosa', 'romantico'] },
  { url: 'packs/fondos/fondos-delicados/06_papel_vintage/051_papel_vintage.jpg', tags: ['vintage', 'papel', 'clasico', 'invitacion'] },
]

const CURATED_BY_URL = new Map(CURATED_FONDOS.map((entry) => [entry.url, entry]))

const STOPWORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'para', 'con',
  'sin', 'en', 'y', 'o', 'al', 'del', 'a', 'que', 'por', 'se', 'su', 'tu',
  'tus', 'mi', 'mis', 'haz', 'hacer', 'quiero', 'necesito', 'diseno',
  'diseño', 'imagen', 'poster', 'quiero', 'hace', 'hacer',
])

/** Sinónimos temáticos del español cotidiano → vocabulario de los packs. */
const SYNONYMS: Record<string, string[]> = {
  gaming: ['gamer', 'esports', 'joystick', 'mando', 'consola'],
  gamer: ['esports', 'joystick', 'mando', 'consola', 'cyberpunk'],
  videojuego: ['gamer', 'mando', 'consola', 'joystick'],
  juego: ['gamer', 'mando', 'consola'],
  futbol: ['deportes', 'deporte', 'fitness', 'esports'],
  deporte: ['deportes', 'fitness'],
  comida: ['gastronomia'],
  gastronomia: ['gastronomia'],
  restaurante: ['gastronomia'],
  menu: ['gastronomia', 'marmol'],
  cocina: ['gastronomia'],
  boda: ['flores', 'familia', 'eventos', 'florales', 'botanicos'],
  casamiento: ['flores', 'familia', 'eventos'],
  matrimonio: ['flores', 'familia', 'eventos'],
  cumpleano: ['cumpleanos', 'fiesta', 'festividades', 'coquette'],
  cumpleanos: ['cumpleanos', 'fiesta', 'festividades', 'coquette'],
  fiesta: ['festividades', 'cumpleanos'],
  evento: ['festividades', 'familia', 'eventos'],
  mascota: ['animales'],
  perro: ['animales'],
  gato: ['animales'],
  animal: ['animales'],
  auto: ['vehiculos', 'maquinaria'],
  vehiculo: ['vehiculos', 'maquinaria'],
  camion: ['vehiculos', 'maquinaria'],
  moto: ['vehiculos'],
  belleza: ['belleza', 'estetica'],
  peluqueria: ['belleza', 'estetica'],
  moda: ['belleza', 'coquette'],
  negocio: ['publicidad', 'negocios', 'profesiones', 'trabajo'],
  empresa: ['publicidad', 'negocios'],
  emprendimiento: ['publicidad', 'negocios'],
  trabajo: ['profesiones', 'herramientas'],
  oficio: ['profesiones', 'herramientas'],
  bebe: ['familia', 'monos', 'corazones', 'coquette'],
  baby: ['familia', 'monos', 'corazones', 'coquette'],
  nacimiento: ['familia', 'coquette'],
  navidad: ['festividades'],
  halloween: ['festividades'],
  amor: ['corazones', 'monos', 'coquette'],
  corazon: ['corazones', 'coquette'],
  flor: ['flores', 'floral', 'botanicos'],
  jardin: ['flores', 'naturaleza', 'botanico'],
  naturaleza: ['flores', 'botanico', 'bosque'],
  bosque: ['naturaleza', 'flores'],
  musica: ['eventos', 'efectos'],
  concierto: ['eventos', 'efectos'],
  banda: ['eventos', 'musica'],
  escuela: ['profesiones', 'trabajo'],
  universidad: ['profesiones', 'trabajo'],
}

function singularize(token: string): string {
  if (token.length > 4 && token.endsWith('es')) return token.slice(0, -2)
  if (token.length > 3 && token.endsWith('s')) return token.slice(0, -1)
  return token
}

/**
 * Separa el pedido en palabras útiles (sin stopwords), las singulariza
 * y suma sinónimos de los packs. "un flyer gamer para un torneo de
 * futbol" → [flyer, gamer, torneo, futbol, esports, mando, …]
 */
export function tokenizeQuery(query: string): string[] {
  const folded = foldText(query)
  const raw = folded.split(/[^a-z0-9]+/).filter(Boolean)
  const out = new Set<string>()
  for (const word of raw) {
    if (STOPWORDS.has(word)) continue
    const singular = singularize(word)
    out.add(word)
    if (singular !== word) out.add(singular)
    const synonyms = SYNONYMS[singular] ?? SYNONYMS[word]
    if (synonyms) for (const synonym of synonyms) out.add(synonym)
  }
  return [...out]
}

function relativeUrl(url: string): string {
  let key = url
  if (key.startsWith('./')) key = key.slice(2)
  if (key.startsWith('/')) key = key.slice(1)
  return key
}

/**
 * Etapa 4: las máscaras `*_mascara.svg` son trazados de recorte, no
 * decoración. Solo SVG: un PNG llamado "mascara_…" (ej. la de soldar
 * de profesiones) es un elemento común y no se toca.
 */
function isMaskSvg(item: PackItem): boolean {
  return relativeUrl(item.url).toLowerCase().endsWith('mascara.svg')
}

export function classifyAsset(item: PackItem): PlannerAssetKind {
  const url = relativeUrl(item.url)
  if (isMaskSvg(item)) return 'mascara'
  if (item.folder === 'Fondos') return 'fondo'
  if (item.folder === 'Marcos') return 'marco'
  if (item.pack === 'pinceladas-texturas' || item.pack === 'efectos-especiales') {
    return 'textura'
  }
  if (item.pack === 'collage-elementos' && url.endsWith('.svg')) return 'textura'
  return 'elemento'
}

function styleOf(item: PackItem): string | undefined {
  const found = COLOR_FILTERS.map((group) => group.label).filter((label) =>
    colorMatches(item, label),
  )
  return found.length > 0 ? found.join('/') : undefined
}

export function toPlannerAsset(item: PackItem): PlannerAsset {
  return {
    url: relativeUrl(item.url),
    name: item.name,
    folder: item.folder,
    pack: item.pack,
    theme: themeOf(item),
    kind: classifyAsset(item),
    style: styleOf(item),
    ...(item.width && item.height
      ? {
          width: item.width,
          height: item.height,
          orientation: subjectOrientationOf(item),
        }
      : {}),
    ...(item.alpha ? { alpha: true } : {}),
    ...(item.avg
      ? { avg: item.avg, luminance: luminanceOf(item.avg) }
      : {}),
    ...(item.bbox ? { bbox: item.bbox } : {}),
  }
}

/** URLs autorizadas para `compileDesign` a partir del contexto. */
export function allowedAssetSet(context: PlannerContextData): Set<string> {
  return new Set(context.assets.map((asset) => asset.url))
}

export type BuildContextOptions = {
  query?: string
  presetId?: string
  maxAssets?: number
  loadItems?: () => Promise<PackItem[]>
}

type Scored = { item: PackItem; score: number }

/** Puntaje de relevancia: término que aparece suma; orientación y alfa ayudan a desempatar. */
function scoreItem(
  item: PackItem,
  terms: string[],
  desired?: AssetOrientation,
  desiredTone?: 'oscuro' | 'claro',
): number {
  if (terms.length === 0) return 0
  const curated = CURATED_BY_URL.get(relativeUrl(item.url))
  const haystack = foldText(
    `${item.search} ${item.url} ${item.pack ?? ''} ${item.folder} ${themeOf(item)} ${
      curated ? curated.tags.join(' ') : ''
    }`,
  )
  let score = 0
  for (const term of terms) {
    if (!term) continue
    if (haystack.includes(term)) score += term.length >= 4 ? 2 : 1
  }
  // Estar curado ayuda a desempatar entre fondos.
  if (curated) score += 1
  // Etapa 2: orientación acorde al formato (los fondos importan más:
  // una vertical en un lienzo horizontal recorta la mitad de la foto).
  // Etapa 6A: manda la orientación del sujeto (bbox), no del lienzo.
  const orientation = subjectOrientationOf(item)
  if (orientation && desired) {
    if (item.folder === 'Fondos') {
      if (orientation === desired) score += 4
      else if (orientation === 'cuadrada') score += 1
    } else if (orientation === desired || orientation === 'cuadrada') {
      score += 1
    }
  }
  // Etapa 6A: tono del fondo según luminancia medida (no por el nombre).
  if (item.folder === 'Fondos' && desiredTone) {
    const lum = luminanceOf(item.avg)
    if (lum !== undefined) {
      if (desiredTone === 'oscuro' && lum < 0.35) score += 3
      if (desiredTone === 'claro' && lum > 0.55) score += 3
    }
  }
  // Etapa 2: si piden sticker/transparente, los PNG con alfa ganan.
  if (
    item.alpha &&
    terms.some((term) =>
      ['transparente', 'transparencia', 'sticker', 'pegatina'].includes(term),
    )
  ) {
    score += 3
  }
  return score
}

function subthemeKey(item: PackItem): string {
  return `${item.pack ?? item.folder}|${themeOf(item)}`
}

/** Selección con diversidad: reparte por subtema sin agotar el primero. */
function pickDiverse(scored: Scored[], quota: number, exclude: Set<string>): PackItem[] {
  if (quota <= 0) return []
  const buckets = new Map<string, PackItem[]>()
  for (const entry of scored) {
    const url = relativeUrl(entry.item.url)
    if (exclude.has(url)) continue
    const key = subthemeKey(entry.item)
    const bucket = buckets.get(key) ?? []
    bucket.push(entry.item)
    buckets.set(key, bucket)
  }
  // El subtema con mejor puntaje va primero en cada ronda.
  const scoreByItem = new Map(scored.map((entry) => [entry.item, entry.score]))
  const order = [...buckets.entries()]
    .map(([key, bucket]) => ({
      key,
      best: Math.max(...bucket.map((item) => scoreByItem.get(item) ?? 0)),
    }))
    .sort((a, b) => b.best - a.best)
    .map((entry) => buckets.get(entry.key)!)
  const picked: PackItem[] = []
  let progressed = true
  while (picked.length < quota && progressed) {
    progressed = false
    for (const bucket of order) {
      const next = bucket.shift()
      if (next) {
        picked.push(next)
        progressed = true
        if (picked.length >= quota) break
      }
    }
  }
  return picked
}

function quotasFor(maxAssets: number): Record<PlannerAssetKind, number> {
  const fractions: Array<[PlannerAssetKind, number]> = [
    ['fondo', 0.2],
    ['elemento', 0.36],
    ['marco', 0.16],
    ['mascara', 0.08],
    ['textura', 0.2],
  ]
  const quotas: Record<PlannerAssetKind, number> = {
    fondo: 0,
    elemento: 0,
    marco: 0,
    mascara: 0,
    textura: 0,
  }
  let assigned = 0
  const remainders = fractions.map(([kind, fraction]) => {
    const exact = maxAssets * fraction
    const base = Math.floor(exact)
    quotas[kind] = base
    assigned += base
    return { kind, rest: exact - base }
  })
  remainders
    .sort((a, b) => b.rest - a.rest)
    .forEach(({ kind }) => {
      if (assigned < maxAssets) {
        quotas[kind] += 1
        assigned += 1
      }
    })
  // Con una selección razonable, que haya al menos un lugar por tipo.
  if (maxAssets >= 12) {
    for (const kind of ['fondo', 'marco', 'textura'] as const) {
      if (quotas[kind] === 0 && quotas.elemento > 1) {
        quotas[kind] = 1
        quotas.elemento -= 1
      }
    }
  }
  return quotas
}

/** Cupos y preselección de fondos curados. */
function selectAssets(
  items: PackItem[],
  terms: string[],
  maxAssets: number,
  desired?: AssetOrientation,
  desiredTone?: 'oscuro' | 'claro',
): PlannerAsset[] {
  const usable = items
  const scored: Scored[] = usable.map((item) => ({
    item,
    score: scoreItem(item, terms, desired, desiredTone),
  }))
  const quotas = quotasFor(maxAssets)
  const chosen: PackItem[] = []
  const used = new Set<string>()

  const byKind = (kind: PlannerAssetKind): Scored[] =>
    scored
      .filter((entry) => classifyAsset(entry.item) === kind)
      .sort((a, b) => b.score - a.score)

  // 1) Fondos curados garantizados (los que matchean el pedido primero).
  const fondoScored = byKind('fondo')
  const curatedPresent = fondoScored.filter((entry) =>
    CURATED_BY_URL.has(relativeUrl(entry.item.url)),
  )
  const curatedMatched = curatedPresent.filter((entry) => entry.score > 1)
  const preseed =
    curatedMatched.length > 0
      ? curatedMatched.slice(0, Math.min(3, quotas.fondo))
      : curatedPresent.slice(0, Math.min(2, quotas.fondo))
  for (const entry of preseed) {
    chosen.push(entry.item)
    used.add(relativeUrl(entry.item.url))
  }

  // 2) El resto por cupo y con diversidad de subtemas. Los cupos son
  // topes: si un tipo tiene pocos recursos relevantes, no se rellena
  // con recursos sin coincidencia. Solo si un tipo no tiene NADA
  // relevante (o no hay pedido) se ofrecen opciones diversas de ese tipo.
  for (const kind of ['fondo', 'elemento', 'marco', 'mascara', 'textura'] as const) {
    const already = chosen.filter((item) => classifyAsset(item) === kind).length
    const missing = quotas[kind] - already
    if (missing <= 0) continue
    const kindScored = byKind(kind)
    const positives = kindScored.filter((entry) => entry.score > 0)
    const candidates = positives.length > 0 ? positives : kindScored
    const picked = pickDiverse(candidates, missing, used)
    for (const item of picked) {
      chosen.push(item)
      used.add(relativeUrl(item.url))
    }
  }

  // 2b) Etapa 4: cada máscara elegida trae su borde.svg hermano (misma
  // carpeta del pack). Si no entró por cupo, ocupa el lugar del marco
  // de menor puntaje o entra si hay lugar dentro del cupo de marcos.
  const scoreByUrl = new Map(scored.map((entry) => [relativeUrl(entry.item.url), entry.score]))
  for (const item of [...chosen]) {
    if (classifyAsset(item) !== 'mascara') continue
    const dir = relativeUrl(item.url).slice(0, relativeUrl(item.url).lastIndexOf('/') + 1)
    const siblingUrl = `${dir}borde.svg`
    if (used.has(siblingUrl)) continue
    const sibling = usable.find((candidate) => relativeUrl(candidate.url) === siblingUrl)
    if (!sibling) continue
    const marcosChosen = chosen.filter((entry) => classifyAsset(entry) === 'marco')
    if (marcosChosen.length < quotas.marco) {
      chosen.push(sibling)
      used.add(siblingUrl)
    } else if (marcosChosen.length > 0) {
      const victim = marcosChosen.reduce((worst, entry) =>
        (scoreByUrl.get(relativeUrl(entry.url)) ?? 0) <
        (scoreByUrl.get(relativeUrl(worst.url)) ?? 0)
          ? entry
          : worst,
      )
      const at = chosen.indexOf(victim)
      if (at >= 0) {
        chosen[at] = sibling
        used.delete(relativeUrl(victim.url))
        used.add(siblingUrl)
      }
    }
  }

  // 3) Solo si quedó casi vacío se completa con lo mejor que haya.
  const minimum = Math.min(12, maxAssets)
  if (chosen.length < minimum) {
    const rest = [...scored].sort((a, b) => b.score - a.score)
    for (const entry of rest) {
      if (chosen.length >= minimum) break
      const url = relativeUrl(entry.item.url)
      if (used.has(url)) continue
      chosen.push(entry.item)
      used.add(url)
    }
  }

  return chosen.slice(0, maxAssets).map(toPlannerAsset)
}

/**
 * Arma el contexto: preset (el pedido manda; si no calza, publicación de
 * Instagram) y una selección equilibrada de assets relevantes para el
 * pedido (búsqueda por palabras con sinónimos y cupos por tipo).
 */
export async function buildPlannerContext(
  options: BuildContextOptions = {},
): Promise<PlannerContextData> {
  const preset =
    PRESETS.find((entry) => entry.id === options.presetId) ?? PRESETS[0]!
  const maxAssets = Math.min(HARD_MAX_ASSETS, Math.max(1, options.maxAssets ?? DEFAULT_MAX_ASSETS))
  const load = options.loadItems ?? loadPackItems
  const items = await load().catch(() => [] as PackItem[])

  const terms = tokenizeQuery(options.query ?? '')
  const desired = desiredOrientationFor(options.query ?? '', preset.width, preset.height)
  const desiredTone = desiredToneFor(options.query ?? '')
  const assets = selectAssets(items, terms, maxAssets, desired, desiredTone)

  return {
    presetId: preset.id,
    presetLabel: preset.label,
    presetWidth: preset.width,
    presetHeight: preset.height,
    assets,
    animationIds: MOTION_PRESETS.map((presetEntry) => presetEntry.id),
    fontRoles: FONT_ROLES,
    recipe: matchRecipe(options.query ?? ''),
  }
}
