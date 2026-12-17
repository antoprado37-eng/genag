import { describe, expect, it } from 'vitest'
import {
  createDocument,
  createEllipseNode,
  createImageNode,
  createRectNode,
  createStarNode,
  createTextNode,
} from '../document/factory'
import type { DesignDocument, Page, TextNode } from '../document/schema'
import { proposalSignature, qualityLabel, scoreDesign } from './quality'

function baseDoc(name: string, background = '#14101f'): { doc: DesignDocument; page: Page } {
  const doc = createDocument(name, { width: 1080, height: 1080 })
  const page = doc.pages[0]!
  page.background = background
  return { doc, page }
}

type TextOpts = {
  x?: number
  y?: number
  w?: number
  h?: number
  size?: number
  fill?: string
  weight?: 400 | 700
  highlight?: string | null
  shadow?: boolean
}

function addText(page: Page, text: string, opts: TextOpts = {}): TextNode {
  const node = createTextNode(page, text)
  node.x = opts.x ?? 108
  node.y = opts.y ?? 100
  node.width = opts.w ?? 864
  node.height = opts.h ?? 60
  node.fontSize = opts.size ?? 32
  node.fill = opts.fill ?? '#ffffff'
  node.stroke = node.fill
  node.fontWeight = opts.weight ?? 400
  if (opts.highlight) node.textBackground = opts.highlight
  if (opts.shadow) node.shadow = { color: '#00000066', blur: 12, offsetX: 0, offsetY: 6 }
  page.nodes.push(node)
  return node
}

function addImage(
  page: Page,
  opts: { x: number; y: number; w: number; h: number; src?: string; locked?: boolean },
) {
  const node = createImageNode(page, opts.src ?? 'packs/elementos/gamer-elementos/mando.png', 768, 768)
  node.x = opts.x
  node.y = opts.y
  node.width = opts.w
  node.height = opts.h
  if (opts.locked) node.locked = true
  page.nodes.push(node)
  return node
}

/** Un diseño completo, parecido a lo que el planner debería entregar. */
function richDoc(): DesignDocument {
  const { doc, page } = baseDoc('Rico')
  addImage(page, { x: 0, y: 0, w: 1080, h: 1080, src: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg', locked: true })
  const veil = createRectNode(page)
  veil.x = 0
  veil.y = 0
  veil.width = 1080
  veil.height = 1080
  veil.fill = '#000000'
  veil.opacity = 0.45
  page.nodes.push(veil)
  const glow = createEllipseNode(page)
  glow.x = 760
  glow.y = -120
  glow.width = 460
  glow.height = 300
  glow.fill = '#ffd23f'
  glow.opacity = 0.3
  glow.rotation = 24
  glow.blendMode = 'screen'
  page.nodes.push(glow)
  const hero = addImage(page, { x: 324, y: 330, w: 432, h: 432 })
  hero.shadow = { color: '#00000088', blur: 40, offsetX: 0, offsetY: 20 }
  addText(page, 'TORNEO RELÁMPAGO', { y: 80, h: 40, size: 26, fill: '#ffd23f', weight: 700 })
  addText(page, 'GRAN TORNEO', { y: 140, w: 920, x: 80, h: 180, size: 140, weight: 700, shadow: true })
  addText(page, 'Premios en efectivo · Inscripción abierta', { y: 800, size: 44, fill: '#b9b7d6', weight: 700 })
  const pill = createRectNode(page)
  pill.x = 324
  pill.y = 900
  pill.width = 432
  pill.height = 72
  pill.fill = '#ffd23f'
  pill.radius = 36
  page.nodes.push(pill)
  addText(page, 'SÁBADO 20 HS', { x: 324, y: 916, w: 432, h: 44, size: 36, fill: '#14101f', weight: 700 })
  const star = createStarNode(page)
  star.x = 940
  star.y = 640
  star.width = 90
  star.height = 110
  star.fill = '#ffd23f'
  star.rotation = 18
  page.nodes.push(star)
  return doc
}

/** El clásico texto chiquito perdido en una página en blanco. */
function poorDoc(): DesignDocument {
  const { doc, page } = baseDoc('Pobre', '#ffffff')
  addText(page, 'hola', { x: 400, y: 500, w: 280, h: 40, size: 28, fill: '#eeeeee' })
  return doc
}

describe('puntaje de calidad visual', () => {
  it('un diseño completo puntúa alto en los cinco criterios', () => {
    const score = scoreDesign(richDoc())
    expect(score.breakdown.protagonismo).toBeGreaterThanOrEqual(70)
    expect(score.breakdown.jerarquia).toBeGreaterThanOrEqual(70)
    expect(score.breakdown.cobertura).toBeGreaterThanOrEqual(60)
    expect(score.breakdown.contraste).toBeGreaterThanOrEqual(70)
    expect(score.breakdown.composicion).toBeGreaterThanOrEqual(60)
    expect(score.total).toBeGreaterThanOrEqual(75)
    expect(qualityLabel(score.total)).toBe('Alta')
  })

  it('un diseño vacío y sin contraste puntúa bajo y avisa', () => {
    const score = scoreDesign(poorDoc())
    expect(score.total).toBeLessThan(40)
    expect(score.breakdown.protagonismo).toBe(0)
    expect(score.breakdown.contraste).toBeLessThan(30)
    expect(score.breakdown.cobertura).toBeLessThan(30)
    expect(qualityLabel(score.total)).toBe('Baja')
    expect(score.warnings.join(' ')).toContain('protagonista')
    expect(score.warnings.join(' ')).toContain('Contraste bajo')
  })

  it('el rico supera al pobre en el total', () => {
    expect(scoreDesign(richDoc()).total).toBeGreaterThan(scoreDesign(poorDoc()).total + 40)
  })

  it('protagonismo: una imagen grande supera a una chica', () => {
    const small = baseDoc('Chica')
    addImage(small.page, { x: 460, y: 460, w: 160, h: 160 })
    addText(small.page, 'titulo', { size: 30 })
    const big = baseDoc('Grande')
    addImage(big.page, { x: 270, y: 270, w: 540, h: 540 })
    addText(big.page, 'titulo', { size: 30 })
    expect(scoreDesign(big.doc).breakdown.protagonismo).toBeGreaterThan(
      scoreDesign(small.doc).breakdown.protagonismo,
    )
    expect(scoreDesign(big.doc).breakdown.protagonismo).toBeGreaterThanOrEqual(85)
  })

  it('jerarquía: tamaños y pesos diferenciados superan a textos todos iguales', () => {
    const flat = baseDoc('Plano')
    addText(flat.page, 'uno', { y: 200, size: 32 })
    addText(flat.page, 'dos', { y: 400, size: 32 })
    addText(flat.page, 'tres', { y: 600, size: 32 })
    const varied = baseDoc('Variada')
    addText(varied.page, 'TITULO GRANDE', { y: 150, h: 170, size: 140, weight: 700 })
    addText(varied.page, 'Subtítulo', { y: 380, size: 48, weight: 700 })
    addText(varied.page, 'detalle chico', { y: 800, size: 24 })
    expect(scoreDesign(varied.doc).breakdown.jerarquia).toBeGreaterThan(
      scoreDesign(flat.doc).breakdown.jerarquia + 30,
    )
    expect(scoreDesign(flat.doc).breakdown.jerarquia).toBeLessThan(50)
  })

  it('cobertura: contenido repartido supera a todo apiñado arriba a la izquierda', () => {
    const clustered = baseDoc('Apiñado')
    addText(clustered.page, 'arriba izquierda', { x: 40, y: 40, w: 300, h: 50, size: 30 })
    addImage(clustered.page, { x: 60, y: 160, w: 200, h: 200 })
    const spread = baseDoc('Repartido')
    addText(spread.page, 'arriba', { x: 40, y: 40, w: 400, h: 50, size: 30 })
    addImage(spread.page, { x: 700, y: 200, w: 300, h: 300 })
    addText(spread.page, 'abajo', { x: 300, y: 900, w: 480, h: 50, size: 30 })
    const star = createStarNode(spread.page)
    star.x = 60
    star.y = 700
    star.width = 140
    star.height = 160
    spread.page.nodes.push(star)
    expect(scoreDesign(spread.doc).breakdown.cobertura).toBeGreaterThan(
      scoreDesign(clustered.doc).breakdown.cobertura + 20,
    )
  })

  it('contraste: blanco sobre oscuro supera a blanco sobre blanco', () => {
    const dark = baseDoc('Oscuro', '#14101f')
    addText(dark.page, 'Hola', { size: 60, fill: '#ffffff' })
    const light = baseDoc('Claro', '#ffffff')
    addText(light.page, 'Hola', { size: 60, fill: '#ffffff' })
    expect(scoreDesign(dark.doc).breakdown.contraste).toBeGreaterThanOrEqual(85)
    expect(scoreDesign(light.doc).breakdown.contraste).toBeLessThan(30)
  })

  it('contraste: en un degradiente manda el extremo peor', () => {
    const { doc, page } = baseDoc('Degradado', '#111827')
    page.gradient = { from: '#111827', to: '#ffffff', angle: 90 }
    addText(page, 'Hola', { size: 60, fill: '#ffffff' })
    expect(scoreDesign(doc).breakdown.contraste).toBeLessThan(40)
  })

  it('contraste sobre foto: el velo negro rescata al texto blanco', () => {
    const bare = baseDoc('Foto pelada')
    addImage(bare.page, { x: 0, y: 0, w: 1080, h: 1080, locked: true })
    addText(bare.page, 'Hola', { size: 60, fill: '#ffffff' })

    const veiled = baseDoc('Foto con velo')
    addImage(veiled.page, { x: 0, y: 0, w: 1080, h: 1080, locked: true })
    const veil = createRectNode(veiled.page)
    veil.x = 0
    veil.y = 0
    veil.width = 1080
    veil.height = 1080
    veil.fill = '#000000'
    veil.opacity = 0.5
    veiled.page.nodes.push(veil)
    addText(veiled.page, 'Hola', { size: 60, fill: '#ffffff' })

    const bareScore = scoreDesign(bare.doc).breakdown.contraste
    const veiledScore = scoreDesign(veiled.doc).breakdown.contraste
    expect(veiledScore).toBeGreaterThan(bareScore + 30)
    expect(veiledScore).toBeGreaterThanOrEqual(65)
  })

  it('contraste: el resaltado atrás del texto se usa como fondo real', () => {
    const { doc, page } = baseDoc('Resaltado', '#ffffff')
    addText(page, 'Hola', { size: 60, fill: '#ffffff', highlight: '#14101f' })
    expect(scoreDesign(doc).breakdown.contraste).toBeGreaterThanOrEqual(85)
  })

  it('composición: variedad y distribución superan a un solo texto centrado', () => {
    expect(scoreDesign(richDoc()).breakdown.composicion).toBeGreaterThan(
      scoreDesign(poorDoc()).breakdown.composicion + 20,
    )
  })

  it('multipágina: promedia las páginas sin que una mala pase desapercibida', () => {
    const doc = richDoc()
    const poor = poorDoc()
    doc.pages.push(poor.pages[0]!)
    const mixed = scoreDesign(doc)
    expect(mixed.total).toBeLessThan(scoreDesign(richDoc()).total)
    expect(mixed.total).toBeGreaterThan(scoreDesign(poorDoc()).total)
    // Etapa 5: pesa también la peor página (0,3), no solo el promedio.
    const average = (scoreDesign(richDoc()).total + scoreDesign(poorDoc()).total) / 2
    expect(mixed.total).toBeLessThan(average)
  })

  it('Etapa 5: textos pisados bajan la composición', () => {
    const overlapped = baseDoc('Pisados')
    addText(overlapped.page, 'TITULO UNO', { x: 90, y: 200, w: 900, h: 120, size: 80, weight: 700 })
    addText(overlapped.page, 'TITULO DOS', { x: 90, y: 240, w: 900, h: 120, size: 80, weight: 700 })
    addImage(overlapped.page, { x: 340, y: 500, w: 400, h: 400 })

    const separated = baseDoc('Separados')
    addText(separated.page, 'TITULO UNO', { x: 90, y: 200, w: 900, h: 120, size: 80, weight: 700 })
    addText(separated.page, 'TITULO DOS', { x: 90, y: 700, w: 900, h: 120, size: 80, weight: 700 })
    addImage(separated.page, { x: 340, y: 420, w: 400, h: 400 })

    expect(scoreDesign(overlapped.doc).breakdown.composicion).toBeLessThan(
      scoreDesign(separated.doc).breakdown.composicion,
    )
  })

  it('Etapa 6: el contraste sobre foto usa el color promedio medido', () => {
    const make = (avg: [number, number, number]) => {
      const { doc, page } = baseDoc('Foto medida')
      addImage(page, {
        x: 0, y: 0, w: 1080, h: 1080, locked: true,
        src: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
      })
      addText(page, 'Hola', { size: 60, fill: '#ffffff' })
      const colors = new Map<string, readonly [number, number, number]>([
        ['packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg', avg],
      ])
      return scoreDesign(doc, colors).breakdown.contraste
    }
    expect(make([240, 240, 240])).toBeLessThan(40)
    expect(make([15, 15, 25])).toBeGreaterThanOrEqual(85)
  })

  it('Etapa 5: la firma detecta duplicadas e ignora el nombre del documento', () => {
    const a = richDoc()
    const b = richDoc()
    b.name = 'Otro nombre'
    const poor = poorDoc()
    expect(proposalSignature(a)).toBe(proposalSignature(b))
    expect(proposalSignature(a)).not.toBe(proposalSignature(poor))
  })

  it('las etiquetas de calidad cortan en 75 y 55', () => {    expect(qualityLabel(90)).toBe('Alta')
    expect(qualityLabel(75)).toBe('Alta')
    expect(qualityLabel(74)).toBe('Media')
    expect(qualityLabel(55)).toBe('Media')
    expect(qualityLabel(54)).toBe('Baja')
  })

  it('una imagen recortada con clip ocupa menos que su rectángulo (Etapa 4)', () => {
    const plain = baseDoc('Sin clip')
    addImage(plain.page, { x: 270, y: 270, w: 540, h: 540 })
    const clipped = baseDoc('Con clip')
    const hero = addImage(clipped.page, { x: 270, y: 270, w: 540, h: 540 })
    hero.clipPathData = 'M0 0h600v600H0z'
    expect(scoreDesign(clipped.doc).breakdown.protagonismo).toBeLessThan(
      scoreDesign(plain.doc).breakdown.protagonismo,
    )
    expect(scoreDesign(clipped.doc).breakdown.protagonismo).toBeGreaterThanOrEqual(50)
  })

  it('los grupos se evalúan por sus hijos (Etapa 4)', () => {
    const { doc, page } = baseDoc('Grupal')
    const hero = createImageNode(page, 'packs/elementos/gamer-elementos/mando.png', 768, 768)
    hero.x = 270
    hero.y = 270
    hero.width = 540
    hero.height = 540
    const title = createTextNode(page, 'GRAN TORNEO')
    title.x = 90
    title.y = 120
    title.width = 900
    title.height = 150
    title.fontSize = 120
    title.fontWeight = 700
    page.nodes.push({
      id: 'g-grupo-prueba',
      type: 'group',
      x: 90,
      y: 120,
      width: 900,
      height: 690,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      children: [hero, title],
    })
    const score = scoreDesign(doc)
    expect(score.breakdown.protagonismo).toBeGreaterThanOrEqual(85)
    expect(score.breakdown.jerarquia).toBeGreaterThan(40)
  })
})
