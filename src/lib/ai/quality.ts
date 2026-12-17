import type {
  DesignDocument,
  Page,
  SceneNode,
} from '../document/schema'

/**
 * GENAG IA — Etapa 3: puntaje determinista de calidad visual.
 *
 * Evalúa el documento YA compilado (geometría y colores reales, no la
 * spec del modelo) con cinco criterios 0..100: protagonismo, jerarquía,
 * cobertura, contraste y composición. Sin IA, sin red y sin tocar el
 * motor: es una función pura sobre el `DesignDocument`.
 *
 * El contraste sobre fotos de fondo no puede medirse por píxel acá, así
 * que se estima con reglas explícitas (velo/resaltado/sombra sobre la
 * foto; color exacto sobre fondos sólidos o degradientes).
 */

export type QualityBreakdown = {
  protagonismo: number
  jerarquia: number
  cobertura: number
  contraste: number
  composicion: number
}

export type QualityScore = {
  total: number
  breakdown: QualityBreakdown
  warnings: string[]
}

const WEIGHTS: QualityBreakdown = {
  protagonismo: 0.25,
  jerarquia: 0.25,
  cobertura: 0.2,
  contraste: 0.2,
  composicion: 0.1,
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

type Rgb = { r: number; g: number; b: number; a: number }

function parseColor(value: string | undefined): Rgb | undefined {
  if (!value) return undefined
  const match = value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i)
  if (!match) return undefined
  const hex = match[1]!
  if (hex.length === 3) {
    return {
      r: Number.parseInt(hex[0]! + hex[0]!, 16),
      g: Number.parseInt(hex[1]! + hex[1]!, 16),
      b: Number.parseInt(hex[2]! + hex[2]!, 16),
      a: 1,
    }
  }
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
    a: hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1,
  }
}

function luminance(color: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b)
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

function compositeOver(foreground: Rgb, alpha: number, background: Rgb): Rgb {
  const a = clamp(foreground.a * alpha, 0, 1)
  return {
    r: Math.round(foreground.r * a + background.r * (1 - a)),
    g: Math.round(foreground.g * a + background.g * (1 - a)),
    b: Math.round(foreground.b * a + background.b * (1 - a)),
    a: 1,
  }
}

function flatten(nodes: SceneNode[]): SceneNode[] {
  const out: SceneNode[] = []
  for (const node of nodes) {
    if (node.type === 'group') out.push(...flatten(node.children))
    else out.push(node)
  }
  return out
}

type Rect = { x: number; y: number; w: number; h: number }

function clippedRect(node: SceneNode, page: Page): Rect {
  const x0 = clamp(node.x, 0, page.width)
  const y0 = clamp(node.y, 0, page.height)
  const x1 = clamp(node.x + node.width, 0, page.width)
  const y1 = clamp(node.y + node.height, 0, page.height)
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) }
}

const areaOf = (rect: Rect) => rect.w * rect.h

function intersection(a: Rect, b: Rect): Rect {
  const x0 = Math.max(a.x, b.x)
  const y0 = Math.max(a.y, b.y)
  const x1 = Math.min(a.x + a.w, b.x + b.w)
  const y1 = Math.min(a.y + a.h, b.y + b.h)
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) }
}

const isFullPageImage = (node: SceneNode, page: Page) =>
  node.type === 'image' &&
  node.x <= 0 &&
  node.y <= 0 &&
  node.width >= page.width &&
  node.height >= page.height

const SHAPE_TYPES = new Set(['rect', 'ellipse', 'star', 'triangle', 'heart', 'diamond'])

function shapeFillColors(node: SceneNode): Rgb[] {
  if (node.type === 'text') return []
  if (!('fillGradient' in node) || !node.fillGradient) {
    const fill = 'fill' in node ? parseColor(node.fill as string) : undefined
    return fill ? [fill] : []
  }
  return node.fillGradient.stops
    .map((stop) => parseColor(stop.color))
    .filter((color): color is Rgb => Boolean(color))
}

/** Color promedio medido de un asset, por URL tal como está en el manifiesto. */
export type AssetColorMap = ReadonlyMap<string, readonly [number, number, number]>

function lookupAvgColor(
  src: string,
  assetColors?: AssetColorMap,
): Rgb | undefined {
  if (!assetColors) return undefined
  const keys = [src, src.replace(/^\//, ''), src.split('/packs/').slice(1).join('/packs/')]
  for (const key of keys) {
    const avg = assetColors.get(key)
    if (avg) return { r: avg[0], g: avg[1], b: avg[2], a: 1 }
  }
  return undefined
}

/** Color de fondo conocido detrás de un texto; undefined si hay foto sin velo claro. */
function knownBackgrounds(
  page: Page,
  below: SceneNode[],
  textRect: Rect,
  assetColors?: AssetColorMap,
): Rgb[] | undefined {
  const center = { x: textRect.x + textRect.w / 2, y: textRect.y + textRect.h / 2, w: 0, h: 0 }
  const overlaps = (node: SceneNode) => {
    const rect = clippedRect(node, page)
    return areaOf(intersection(rect, textRect)) >= areaOf(textRect) * 0.25 ||
      areaOf(intersection(rect, center)) > 0
  }

  let hasPhoto = false
  let photoAvg: Rgb | undefined
  let candidates: Rgb[] = page.gradient
    ? [parseColor(page.gradient.from), parseColor(page.gradient.to)].filter(
        (c): c is Rgb => Boolean(c),
      )
    : [parseColor(page.background)].filter((c): c is Rgb => Boolean(c))
  if (candidates.length === 0) candidates = [{ r: 255, g: 255, b: 255, a: 1 }]

  for (const node of below) {
    if (!overlaps(node)) continue
    if (node.type === 'image') {
      hasPhoto = true
      photoAvg = lookupAvgColor(node.src, assetColors) ?? photoAvg
      continue
    }
    if (hasPhoto) continue
    if (!SHAPE_TYPES.has(node.type)) continue
    const fills = shapeFillColors(node)
    if (fills.length === 0) continue
    const next: Rgb[] = []
    for (const bg of candidates) {
      for (const fill of fills) {
        if (fill.a * node.opacity <= 0.01) continue
        next.push(compositeOver(fill, node.opacity, bg))
        if (next.length >= 4) break
      }
      if (next.length >= 4) break
    }
    if (next.length > 0) candidates = next
  }

  if (!hasPhoto) return candidates

  // Foto detrás: con color promedio medido se estima directo; sin él,
  // solo si hay velo (forma semitransparente) encima.
  let estimated: Rgb = photoAvg ?? { r: 128, g: 128, b: 128, a: 1 }
  let veilAlpha = 0
  for (const node of below) {
    if (!SHAPE_TYPES.has(node.type) || !overlaps(node)) continue
    for (const fill of shapeFillColors(node)) {
      const alpha = fill.a * node.opacity
      if (alpha > 0.01) {
        estimated = compositeOver(fill, node.opacity, estimated)
        veilAlpha = Math.max(veilAlpha, alpha)
      }
    }
  }
  return veilAlpha >= 0.2 || photoAvg ? [estimated] : undefined
}

function scoreFromRatio(ratio: number): number {
  if (ratio >= 7) return 100
  if (ratio >= 4.5) return 85
  if (ratio >= 3) return 65
  if (ratio >= 2) return 40
  if (ratio >= 1.5) return 20
  return 5
}

function textContrastScore(page: Page, nodes: SceneNode[], assetColors?: AssetColorMap): number {
  const texts = nodes.filter((node) => node.type === 'text')
  if (texts.length === 0) return 50
  let weighted = 0
  let totalWeight = 0
  for (const text of texts) {
    if (text.type !== 'text') continue
    const index = nodes.indexOf(text)
    const below = nodes.slice(0, index)
    const rect = clippedRect(text, page)
    const weight = Math.max(8, text.fontSize)
    totalWeight += weight

    const highlight = parseColor(text.textBackground ?? undefined)
    let ratio: number
    if (highlight) {
      const fills = text.fillGradient
        ? text.fillGradient.stops
            .map((s) => parseColor(s.color))
            .filter((c): c is Rgb => Boolean(c))
        : [parseColor(text.fill)].filter((c): c is Rgb => Boolean(c))
      ratio = fills.length > 0
        ? Math.min(...fills.map((fill) => contrastRatio(fill, highlight)))
        : 2
    } else if (text.fillImageSrc && !text.fillGradient) {
      ratio = 1.8
    } else {
      const backgrounds = knownBackgrounds(page, below, rect, assetColors)
      const fills = text.fillGradient
        ? text.fillGradient.stops
            .map((s) => parseColor(s.color))
            .filter((c): c is Rgb => Boolean(c))
        : [parseColor(text.fill)].filter((c): c is Rgb => Boolean(c))
      if (backgrounds && fills.length > 0) {
        ratio = Math.min(
          ...fills.map((fill) =>
            Math.min(...backgrounds.map((bg) => contrastRatio(fill, bg))),
          ),
        )
      } else {
        // Foto sin velo: la sombra ayuda un poco; sin nada, contraste pobre.
        ratio = text.shadow ? 2.2 : 1.4
      }
    }
    weighted += scoreFromRatio(ratio) * weight
  }
  return totalWeight > 0 ? weighted / totalWeight : 50
}

function scorePage(page: Page, assetColors?: AssetColorMap): QualityBreakdown {
  const nodes = flatten(page.nodes)
  const pageArea = page.width * page.height
  const content = nodes.filter((node) => !isFullPageImage(node, page))
  const hasBackgroundPhoto = nodes.some((node) => isFullPageImage(node, page))

  // ---- Protagonismo: el elemento más grande que llama la atención.
  let heroArea = 0
  for (const node of content) {
    let frac = areaOf(clippedRect(node, page)) / pageArea
    // Etapa 4: lo recortado (clip o marco con forma) ocupa menos que su rect.
    if (
      node.type === 'image' &&
      (node.clipPathData || (node.frameShape && node.frameShape !== 'rect'))
    ) {
      frac *= 0.78
    }
    if (node.type === 'image' && frac <= 0.9) heroArea = Math.max(heroArea, frac)
    else if (node.type === 'svg' && frac <= 0.5) heroArea = Math.max(heroArea, frac)
    else if (node.type === 'text' && node.fontSize >= page.width * 0.065) {
      heroArea = Math.max(heroArea, frac)
    } else if (node.type === 'star' || node.type === 'heart' || node.type === 'diamond') {
      heroArea = Math.max(heroArea, frac)
    }
  }
  let protagonismo =
    heroArea >= 0.2 ? 100
    : heroArea >= 0.12 ? 85
    : heroArea >= 0.06 ? 65
    : heroArea >= 0.03 ? 45
    : heroArea > 0 ? 25
    : 0
  if (hasBackgroundPhoto && protagonismo < 60) protagonismo = 60

  // ---- Jerarquía tipográfica.
  const texts = nodes.filter((node) => node.type === 'text')
  let jerarquia = 0
  if (texts.length > 0) {
    const sizes = texts.map((t) => (t.type === 'text' ? t.fontSize : 0)).filter((s) => s > 0)
    const maxSize = Math.max(...sizes)
    const minSize = Math.min(...sizes)
    const titlePart = 35 * clamp(maxSize / page.width / 0.07, 0, 1)
    const sorted = [...sizes].sort((a, b) => b - a)
    let levels = 0
    let lastDistinct = Number.POSITIVE_INFINITY
    for (const size of sorted) {
      if (size < lastDistinct / 1.18) {
        levels += 1
        lastDistinct = size
      }
    }
    const levelPart = levels >= 3 ? 40 : levels === 2 ? 30 : 15
    const weights = new Set(texts.map((t) => (t.type === 'text' ? t.fontWeight : 400)))
    const weightPart = weights.has(400) && weights.has(700) ? 15 : weights.has(700) ? 8 : 4
    const ratio = maxSize / Math.max(1, minSize)
    const ratioPart = ratio >= 2.2 ? 10 : ratio >= 1.6 ? 7 : ratio >= 1.3 ? 4 : 0
    jerarquia = titlePart + levelPart + weightPart + ratioPart
  }

  // ---- Cobertura: grilla 4x4 ocupada por contenido (sin contar el fondo).
  const cells: boolean[] = Array(16).fill(false) as boolean[]
  const cellW = page.width / 4
  const cellH = page.height / 4
  for (const node of content) {
    const rect = clippedRect(node, page)
    if (areaOf(rect) === 0) continue
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const cell = { x: gx * cellW, y: gy * cellH, w: cellW, h: cellH }
        if (areaOf(intersection(rect, cell)) > areaOf(cell) * 0.02) {
          cells[gy * 4 + gx] = true
        }
      }
    }
  }
  const occupied = cells.filter(Boolean).length
  const quadrantOccupied = [0, 1, 2, 3].map((q) => {
    const rows = q < 2 ? [0, 1] : [2, 3]
    const cols = q % 2 === 0 ? [0, 1] : [2, 3]
    return rows.reduce(
      (acc, gy) => acc + cols.filter((gx) => cells[gy * 4 + gx]).length,
      0,
    )
  })
  const minQuadrant = Math.min(...quadrantOccupied)
  const cobertura = 100 * (0.65 * (occupied / 16) + 0.35 * (minQuadrant / 4))

  // ---- Contraste de textos contra lo que tienen detrás.
  const contraste = textContrastScore(page, nodes, assetColors)

  // ---- Composición: cantidad, variedad, equilibrio y efectos.
  const countScore = Math.min(100, content.length * 12)
  const variety = new Set(content.map((node) => node.type)).size
  const varietyScore = Math.min(100, variety * 25)
  let centroidScore = 0
  let quadrantScore = 0
  if (content.length > 0) {
    let weightSum = 0
    let cx = 0
    let cy = 0
    const quadrantAreas = [0, 0, 0, 0]
    for (const node of content) {
      const rect = clippedRect(node, page)
      const area = areaOf(rect)
      if (area === 0) continue
      const centerX = rect.x + rect.w / 2
      const centerY = rect.y + rect.h / 2
      cx += centerX * area
      cy += centerY * area
      weightSum += area
      const q = (centerY >= page.height / 2 ? 2 : 0) + (centerX >= page.width / 2 ? 1 : 0)
      quadrantAreas[q] = (quadrantAreas[q] ?? 0) + area
    }
    if (weightSum > 0) {
      const dx = cx / weightSum - page.width / 2
      const dy = cy / weightSum - page.height / 2
      const dist = Math.hypot(dx, dy)
      const diag = Math.hypot(page.width, page.height)
      centroidScore = 100 * (1 - Math.min(1, dist / (0.3 * diag)))
      const minShare = Math.min(...quadrantAreas.map((a) => a / weightSum))
      quadrantScore = clamp((minShare / 0.25) * 100, 0, 100)
    }
  }
  const effectKinds = new Set<string>()
  for (const node of content) {
    if (node.rotation !== 0) effectKinds.add('rotation')
    if ('shadow' in node && node.shadow) effectKinds.add('shadow')
    if ('shadows' in node && Array.isArray(node.shadows) && node.shadows.length > 0) {
      effectKinds.add('shadow')
    }
    if ('fillGradient' in node && node.fillGradient) effectKinds.add('gradient')
    if (node.blendMode && node.blendMode !== 'normal') effectKinds.add('blend')
    if (node.type === 'image' && node.filters && Object.keys(node.filters).length > 0) {
      effectKinds.add('filters')
    }
    if (node.opacity < 0.9) effectKinds.add('opacity')
  }
  const effectsScore = Math.min(100, (effectKinds.size / 3) * 100)
  // Etapa 5A: textos pisados o fuera de la página restan composición.
  let overlapPairs = 0
  let outsideTexts = 0
  const textNodes = nodes.filter((node) => node.type === 'text')
  for (let i = 0; i < textNodes.length; i++) {
    const a = textNodes[i]!
    const aRect = clippedRect(a, page)
    const unclippedArea = a.width * a.height
    if (unclippedArea > 0 && areaOf(aRect) < unclippedArea * 0.75) outsideTexts += 1
    for (let j = i + 1; j < textNodes.length; j++) {
      const bRect = clippedRect(textNodes[j]!, page)
      const overlap = areaOf(intersection(aRect, bRect))
      if (overlap > Math.min(areaOf(aRect), areaOf(bRect)) * 0.1 && overlap > 0) {
        overlapPairs += 1
      }
    }
  }
  const overlapPenalty = Math.min(35, overlapPairs * 12) + Math.min(20, outsideTexts * 10)
  const composicion =
    countScore * 0.25 +
    varietyScore * 0.25 +
    centroidScore * 0.25 +
    quadrantScore * 0.15 +
    effectsScore * 0.1 -
    overlapPenalty

  return {
    protagonismo: Math.round(clamp(protagonismo, 0, 100)),
    jerarquia: Math.round(clamp(jerarquia, 0, 100)),
    cobertura: Math.round(clamp(cobertura, 0, 100)),
    contraste: Math.round(clamp(contraste, 0, 100)),
    composicion: Math.round(clamp(composicion, 0, 100)),
  }
}

const weightedTotal = (b: QualityBreakdown) =>
  Math.round(
    WEIGHTS.protagonismo * b.protagonismo +
      WEIGHTS.jerarquia * b.jerarquia +
      WEIGHTS.cobertura * b.cobertura +
      WEIGHTS.contraste * b.contraste +
      WEIGHTS.composicion * b.composicion,
  )

/**
 * Puntaje 0..100 de un diseño. En documentos multipágina combina el
 * promedio con la peor página (0,7/0,3): ninguna página mala debería
 * pasar desapercibida diluida entre las demás.
 */
export function scoreDesign(doc: DesignDocument, assetColors?: AssetColorMap): QualityScore {
  const pages = doc.pages.length > 0 ? doc.pages : []
  const breakdown: QualityBreakdown = {
    protagonismo: 0,
    jerarquia: 0,
    cobertura: 0,
    contraste: 0,
    composicion: 0,
  }
  const pageTotals: number[] = []
  for (const page of pages) {
    const score = scorePage(page, assetColors)
    pageTotals.push(weightedTotal(score))
    ;(Object.keys(breakdown) as Array<keyof QualityBreakdown>).forEach((key) => {
      breakdown[key] += score[key]
    })
  }
  if (pages.length > 0) {
    ;(Object.keys(breakdown) as Array<keyof QualityBreakdown>).forEach((key) => {
      breakdown[key] = Math.round(breakdown[key] / pages.length)
    })
  }
  const averageTotal = weightedTotal(breakdown)
  const total =
    pageTotals.length > 1
      ? Math.round(0.7 * averageTotal + 0.3 * Math.min(...pageTotals))
      : averageTotal

  const warnings: string[] = []
  if (breakdown.protagonismo < 50) {
    warnings.push('Sin un elemento protagonista grande y claro')
  }
  if (breakdown.jerarquia < 50) {
    warnings.push('Jerarquía tipográfica débil: diferenciá más título, subtítulo y cuerpo')
  }
  if (breakdown.cobertura < 40) {
    warnings.push('Quedan zonas grandes de la página vacías')
  }
  if (breakdown.contraste < 55) {
    warnings.push('Contraste bajo entre los textos y el fondo en alguna parte')
  }
  if (breakdown.composicion < 50) {
    warnings.push('Composición pobre: pocos elementos o mal distribuidos')
  }

  return { total, breakdown, warnings }
}

const basename = (url: string) => url.split('/').pop()?.split('?')[0] ?? url

/**
 * Firma gruesa de una propuesta (primera página) para detectar
 * duplicadas: fondo + héroe + paleta frecuente + estructura. Dos
 * specs con la misma firma son, a efectos de variedad, la misma
 * propuesta con otro nombre.
 */
export function proposalSignature(doc: DesignDocument): string {
  const page = doc.pages[0]
  if (!page) return 'sin-paginas'
  const nodes = flatten(page.nodes)
  const pageArea = page.width * page.height
  const backgroundImage = nodes.find((node) => isFullPageImage(node, page))
  const background = backgroundImage && backgroundImage.type === 'image'
    ? `foto:${basename(backgroundImage.src)}`
    : page.gradient
      ? `grad:${page.gradient.from}>${page.gradient.to}`
      : `color:${page.background.toLowerCase()}`

  let hero = 'sin-heroe'
  let heroArea = 0
  for (const node of nodes) {
    if (isFullPageImage(node, page)) continue
    if (node.type !== 'image' && node.type !== 'svg') continue
    const area = areaOf(clippedRect(node, page)) / pageArea
    if (area > heroArea) {
      heroArea = area
      hero = basename(node.src)
    }
  }

  const colorCounts = new Map<string, number>()
  const bump = (value: string | undefined) => {
    if (!value) return
    const parsed = parseColor(value)
    if (!parsed || parsed.a < 0.5) return
    const key = value.toLowerCase()
    colorCounts.set(key, (colorCounts.get(key) ?? 0) + 1)
  }
  for (const node of nodes) {
    if (node.type === 'text') {
      bump(node.fill)
      if (node.fillGradient) node.fillGradient.stops.forEach((s) => bump(s.color))
    } else if (SHAPE_TYPES.has(node.type)) {
      bump((node as { fill?: string }).fill)
      if ('fillGradient' in node && node.fillGradient) {
        node.fillGradient.stops.forEach((s) => bump(s.color))
      }
    }
  }
  const palette = [...colorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([color]) => color)
    .join(',')

  const typeCounts = new Map<string, number>()
  for (const node of nodes) typeCounts.set(node.type, (typeCounts.get(node.type) ?? 0) + 1)
  const structure = [...typeCounts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([type, count]) => `${type}x${count}`)
    .join(',')
  const biggestText = nodes
    .filter((node) => node.type === 'text')
    .sort((a, b) => (b.type === 'text' ? b.fontSize : 0) - (a.type === 'text' ? a.fontSize : 0))[0]
  const titleBand = biggestText ? Math.round((biggestText.y / page.height) * 10) / 10 : -1

  return `${background}|${hero}|${palette}|${structure}|titulo@${titleBand}`
}

/** Etiqueta corta para mostrar el puntaje en la interfaz. */
export function qualityLabel(total: number): 'Alta' | 'Media' | 'Baja' {
  if (total >= 75) return 'Alta'
  if (total >= 55) return 'Media'
  return 'Baja'
}
