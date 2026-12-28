import { describe, expect, it } from 'vitest'
import { calculatePinchView, type PinchStart } from './pinch'

const start: PinchStart = {
  zoom: 1,
  x: -40,
  y: -20,
  distance: 100,
  center: { x: 100, y: 80 },
}

describe('zoom por pellizco', () => {
  it('mantiene el mismo punto del diseño bajo los dedos al acercar', () => {
    expect(calculatePinchView(start, 200, start.center, 1, 6)).toEqual({
      zoom: 2,
      x: -180,
      y: -120,
    })
  })

  it('acompaña el movimiento del centro sin perder el punto anclado', () => {
    expect(calculatePinchView(start, 150, { x: 130, y: 110 }, 1, 6)).toEqual({
      zoom: 1.5,
      x: -80,
      y: -40,
    })
  })

  it('no supera el zoom máximo ni baja del mínimo', () => {
    expect(calculatePinchView(start, 900, start.center, 1, 6).zoom).toBe(6)
    expect(calculatePinchView({ ...start, zoom: 2 }, 1, start.center, 1, 6).zoom).toBe(1)
  })

  it('tolera distancias nulas o no finitas sin dividir por cero', () => {
    const result = calculatePinchView({ ...start, distance: 0 }, Number.NaN, start.center, 1, 6)
    expect(Number.isFinite(result.zoom)).toBe(true)
    expect(Number.isFinite(result.x)).toBe(true)
    expect(Number.isFinite(result.y)).toBe(true)
  })
})
