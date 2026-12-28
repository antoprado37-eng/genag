import { describe, expect, it } from 'vitest'
import type { ImageNode } from '../document/schema'
import { imagePointFromPage, imageStrokeSegments, pathIntersectsEraseStroke } from './image-eraser'

const photo = (patch: Partial<ImageNode> = {}): ImageNode => ({
  id: 'photo',
  type: 'image',
  x: 100,
  y: 50,
  width: 200,
  height: 100,
  rotation: 0,
  opacity: 1,
  locked: false,
  visible: true,
  src: 'data:image/png;base64,AA==',
  naturalWidth: 400,
  naturalHeight: 200,
  ...patch,
})

describe('borrador de imágenes', () => {
  it('convierte el centro visible a las coordenadas originales', () => {
    expect(imagePointFromPage(photo(), { x: 200, y: 100 })).toEqual({ x: 200, y: 100 })
  })

  it('respeta el recorte de la imagen', () => {
    const node = photo({ crop: { left: 0.25, right: 0.25, top: 0.1, bottom: 0.1 } })
    expect(imagePointFromPage(node, { x: 200, y: 100 })).toEqual({ x: 200, y: 100 })
    expect(imagePointFromPage(node, { x: 100, y: 50 })).toEqual({ x: 100, y: 20 })
  })

  it('respeta el giro y los volteos', () => {
    const node = photo({ rotation: 90, flipX: true })
    expect(imagePointFromPage(node, { x: 200, y: 100 })).toEqual({ x: 200, y: 100 })
    const point = imagePointFromPage(node, { x: 200, y: 0 })
    expect(point?.x).toBeCloseTo(400)
    expect(point?.y).toBeCloseTo(100)
  })

  it('no devuelve puntos fuera de la foto', () => {
    expect(imagePointFromPage(photo(), { x: 50, y: 100 })).toBeNull()
  })

  it('borra un recorrido que entra desde fuera de los bordes', () => {
    expect(imageStrokeSegments(photo(), [{ x: 50, y: 100 }, { x: 350, y: 100 }])).toEqual([
      [{ x: 0, y: 100 }, { x: 400, y: 100 }],
    ])
  })

  it('mantiene separados los tramos cuando el recorrido sale y vuelve a entrar', () => {
    expect(imageStrokeSegments(photo(), [
      { x: 150, y: 100 }, { x: 350, y: 100 }, { x: 150, y: 100 },
    ])).toEqual([
      [{ x: 100, y: 100 }, { x: 400, y: 100 }],
      [{ x: 400, y: 100 }, { x: 100, y: 100 }],
    ])
  })
})

describe('borrador de trazos', () => {
  const line = {
    x: 10,
    y: 20,
    strokeWidth: 2,
    points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
  }

  it('borra cuando el recorrido cruza el trazo aunque empiece lejos', () => {
    expect(pathIntersectsEraseStroke(line, [{ x: 50, y: 40 }, { x: 50, y: 18 }], 6)).toBe(true)
  })

  it('no borra trazos fuera del recorrido', () => {
    expect(pathIntersectsEraseStroke(line, [{ x: 0, y: 80 }, { x: 100, y: 80 }], 6)).toBe(false)
  })

  it('detecta un toque con un solo punto', () => {
    expect(pathIntersectsEraseStroke(line, [{ x: 60, y: 20 }], 6)).toBe(true)
  })

  it('no confunde segmentos paralelos y separados', () => {
    expect(pathIntersectsEraseStroke(line, [{ x: 0, y: 80 }, { x: 100, y: 80 }], 2)).toBe(false)
  })
})
