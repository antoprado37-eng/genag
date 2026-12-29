import { describe, expect, it } from 'vitest'
import { refineMaskValue } from './removeBg'

describe('refinamiento de máscara', () => {
  it('elimina solo el ruido casi invisible', () => {
    expect(refineMaskValue(0)).toBe(0)
    expect(refineMaskValue(10)).toBe(0)
    expect(refineMaskValue(255)).toBe(255)
  })

  it('conserva transiciones suaves en cabello y bordes finos', () => {
    expect(refineMaskValue(80)).toBeGreaterThan(0)
    expect(refineMaskValue(80)).toBeLessThan(255)
    expect(refineMaskValue(128)).toBeCloseTo(128, 0)
    expect(refineMaskValue(180)).toBeGreaterThan(refineMaskValue(80))
  })

  it('mantiene la máscara en orden creciente', () => {
    const values = [0, 10, 40, 80, 128, 180, 220, 245, 255].map(refineMaskValue)
    expect(values).toEqual([...values].sort((a, b) => a - b))
  })
})


describe('relleno de huecos de la máscara', () => {
  it('conserva transparente el exterior conectado al borde', async () => {
    const { fillInteriorHoles } = await import('./removeBg')
    const alpha = new Uint8ClampedArray(25).fill(255)
    alpha[0] = 0
    alpha[1] = 0
    alpha[5] = 0
    fillInteriorHoles(alpha, 5, 5)
    expect(alpha[0]).toBe(0)
    expect(alpha[1]).toBe(0)
    expect(alpha[5]).toBe(0)
  })

  it('rellena huecos interiores sin tocar el exterior', async () => {
    const { fillInteriorHoles } = await import('./removeBg')
    const alpha = new Uint8ClampedArray(25).fill(255)
    alpha[12] = 0
    alpha[0] = 0
    fillInteriorHoles(alpha, 5, 5)
    expect(alpha[12]).toBe(255)
    expect(alpha[0]).toBe(0)
  })

  it('rechaza dimensiones que no corresponden a la máscara', async () => {
    const { fillInteriorHoles } = await import('./removeBg')
    expect(() => fillInteriorHoles(new Uint8ClampedArray(4), 3, 3)).toThrow('Dimensiones inválidas')
  })
})
