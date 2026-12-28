import type { ImageNode } from '../document/schema'

export type PagePoint = { x: number; y: number }

/** Convierte un punto del lienzo a píxeles de la foto original. */
export function imagePointFromPage(node: ImageNode, point: PagePoint): PagePoint | null {
  const angle = (-node.rotation * Math.PI) / 180
  const cx = node.x + node.width / 2
  const cy = node.y + node.height / 2
  const dx = point.x - cx
  const dy = point.y - cy
  const localX = dx * Math.cos(angle) - dy * Math.sin(angle) + node.width / 2
  const localY = dx * Math.sin(angle) + dy * Math.cos(angle) + node.height / 2
  if (localX < 0 || localY < 0 || localX > node.width || localY > node.height) return null

  const crop = node.crop
  const left = crop?.left ?? 0
  const right = crop?.right ?? 0
  const top = crop?.top ?? 0
  const bottom = crop?.bottom ?? 0
  let x = left + (localX / node.width) * (1 - left - right)
  let y = top + (localY / node.height) * (1 - top - bottom)
  if (node.flipX) x = 1 - x
  if (node.flipY) y = 1 - y
  return { x: x * node.naturalWidth, y: y * node.naturalHeight }
}

/** Aplica un trazo transparente sobre la foto original y devuelve un PNG. */
export async function eraseImageStroke(
  node: ImageNode,
  points: PagePoint[],
  brushWidth: number,
): Promise<string> {
  if (!points.length) return node.src
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = node.src
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('No se pudo cargar la imagen para borrarla.'))
  })

  const width = Math.max(1, Math.round(node.naturalWidth))
  const height = Math.max(1, Math.round(node.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No se pudo preparar el borrador.')
  context.drawImage(image, 0, 0, width, height)

  const mapped = points.map((point) => imagePointFromPage(node, point)).filter((point): point is PagePoint => point !== null)
  if (!mapped.length) return node.src
  const cropWidth = width * (1 - (node.crop?.left ?? 0) - (node.crop?.right ?? 0))
  const lineWidth = Math.max(1, (brushWidth / Math.max(1, node.width)) * cropWidth)
  context.save()
  context.globalCompositeOperation = 'destination-out'
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = lineWidth
  context.beginPath()
  context.moveTo(mapped[0]!.x, mapped[0]!.y)
  for (const point of mapped.slice(1)) context.lineTo(point.x, point.y)
  if (mapped.length === 1) context.lineTo(mapped[0]!.x + 0.1, mapped[0]!.y + 0.1)
  context.stroke()
  context.restore()

  const result = canvas.toDataURL('image/png')
  if (result.length > 7_800_000) throw new Error('La imagen editada supera el límite de tamaño.')
  return result
}


/** Comprueba si el recorrido del borrador toca un trazo del lienzo. */
export function pathIntersectsEraseStroke(
  node: Pick<import('../document/schema').PathNode, 'x' | 'y' | 'points' | 'strokeWidth'>,
  stroke: PagePoint[],
  brushWidth: number,
): boolean {
  if (stroke.length === 0 || node.points.length < 2) return false
  const radius = Math.max(1, brushWidth) / 2 + node.strokeWidth / 2
  const path = node.points.map((point) => ({ x: node.x + point.x, y: node.y + point.y }))
  const distanceToSegment = (p: PagePoint, a: PagePoint, b: PagePoint): number => {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = dx * dx + dy * dy
    const t = length > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t))
  }
  const segmentsCross = (a: PagePoint, b: PagePoint, c: PagePoint, d: PagePoint): boolean => {
    const cross = (p: PagePoint, q: PagePoint, r: PagePoint) =>
      (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
    const abC = cross(a, b, c)
    const abD = cross(a, b, d)
    const cdA = cross(c, d, a)
    const cdB = cross(c, d, b)
    const within = (value: number, aValue: number, bValue: number) =>
      value >= Math.min(aValue, bValue) - 1e-9 && value <= Math.max(aValue, bValue) + 1e-9
    return abC * abD <= 0 && cdA * cdB <= 0 &&
      within(c.x, a.x, b.x) && within(c.y, a.y, b.y) &&
      within(d.x, a.x, b.x) && within(d.y, a.y, b.y) ||
      (Math.abs(abC) < 1e-9 && within(c.x, a.x, b.x) && within(c.y, a.y, b.y)) ||
      (Math.abs(abD) < 1e-9 && within(d.x, a.x, b.x) && within(d.y, a.y, b.y)) ||
      (Math.abs(cdA) < 1e-9 && within(a.x, c.x, d.x) && within(a.y, c.y, d.y)) ||
      (Math.abs(cdB) < 1e-9 && within(b.x, c.x, d.x) && within(b.y, c.y, d.y))
  }
  const strokeSegments = stroke.length === 1
    ? [[stroke[0]!, stroke[0]!] as const]
    : stroke.slice(1).map((point, index) => [stroke[index]!, point] as const)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!
    const b = path[i]!
    for (const [c, d] of strokeSegments) {
      if (segmentsCross(a, b, c, d) ||
        distanceToSegment(a, c, d) <= radius ||
        distanceToSegment(b, c, d) <= radius ||
        distanceToSegment(c, a, b) <= radius ||
        distanceToSegment(d, a, b) <= radius) return true
    }
  }
  return false
}
