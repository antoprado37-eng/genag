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

/** Recorta cada segmento del borrador contra el rectángulo visible de la foto.
 * Así también funciona cuando el dedo empieza o termina fuera de la imagen. */
export function imageStrokeSegments(node: ImageNode, points: PagePoint[]): PagePoint[][] {
  if (points.length === 0) return []
  const toLocal = (point: PagePoint): PagePoint => {
    const angle = (-node.rotation * Math.PI) / 180
    const dx = point.x - (node.x + node.width / 2)
    const dy = point.y - (node.y + node.height / 2)
    return {
      x: dx * Math.cos(angle) - dy * Math.sin(angle) + node.width / 2,
      y: dx * Math.sin(angle) + dy * Math.cos(angle) + node.height / 2,
    }
  }
  const toImage = (point: PagePoint): PagePoint => {
    let x = (node.crop?.left ?? 0) + (point.x / node.width) * (1 - (node.crop?.left ?? 0) - (node.crop?.right ?? 0))
    let y = (node.crop?.top ?? 0) + (point.y / node.height) * (1 - (node.crop?.top ?? 0) - (node.crop?.bottom ?? 0))
    if (node.flipX) x = 1 - x
    if (node.flipY) y = 1 - y
    return { x: x * node.naturalWidth, y: y * node.naturalHeight }
  }
  const clip = (a: PagePoint, b: PagePoint): PagePoint[] | null => {
    const dx = b.x - a.x, dy = b.y - a.y
    let t0 = 0, t1 = 1
    const tests: Array<[number, number]> = [[-dx, a.x], [dx, node.width - a.x], [-dy, a.y], [dy, node.height - a.y]]
    for (const [p, q] of tests) {
      if (Math.abs(p) < 1e-12) { if (q < 0) return null; continue }
      const t = q / p
      if (p < 0) t0 = Math.max(t0, t)
      else t1 = Math.min(t1, t)
      if (t0 > t1) return null
    }
    return [{ x: a.x + t0 * dx, y: a.y + t0 * dy }, { x: a.x + t1 * dx, y: a.y + t1 * dy }]
  }
  const local = points.map(toLocal)
  if (local.length === 1) {
    const p = local[0]!
    return p.x >= 0 && p.y >= 0 && p.x <= node.width && p.y <= node.height ? [[toImage(p)]] : []
  }
  const result: PagePoint[][] = []
  for (let i = 1; i < local.length; i++) {
    const clipped = clip(local[i - 1]!, local[i]!)
    if (clipped) result.push(clipped.map(toImage))
  }
  return result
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

  const segments = imageStrokeSegments(node, points)
  if (!segments.length) return node.src
  const cropWidth = width * (1 - (node.crop?.left ?? 0) - (node.crop?.right ?? 0))
  const lineWidth = Math.max(1, (brushWidth / Math.max(1, node.width)) * cropWidth)
  context.save()
  context.globalCompositeOperation = 'destination-out'
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = lineWidth
  for (const segment of segments) {
    if (!segment.length) continue
    context.beginPath()
    context.moveTo(segment[0]!.x, segment[0]!.y)
    for (const point of segment.slice(1)) context.lineTo(point.x, point.y)
    if (segment.length === 1) context.lineTo(segment[0]!.x + 0.1, segment[0]!.y + 0.1)
    context.stroke()
  }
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
    const overlaps = (a0: number, a1: number, b0: number, b1: number) =>
      Math.max(Math.min(a0, a1), Math.min(b0, b1)) <=
      Math.min(Math.max(a0, a1), Math.max(b0, b1)) + 1e-9
    return abC * abD <= 0 && cdA * cdB <= 0 &&
      overlaps(a.x, b.x, c.x, d.x) && overlaps(a.y, b.y, c.y, d.y)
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
