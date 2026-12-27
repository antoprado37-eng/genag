import { describe, expect, it } from 'vitest'
import type { ImageNode } from '../document/schema'
import { imagePointFromPage } from './image-eraser'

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
})
