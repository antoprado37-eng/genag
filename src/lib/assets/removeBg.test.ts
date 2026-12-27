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
    expect(refineMaskValue(128)).toBeCloseTo(128, -1)
    expect(refineMaskValue(180)).toBeGreaterThan(refineMaskValue(80))
  })

  it('mantiene la máscara en orden creciente', () => {
    const values = [0, 10, 40, 80, 128, 180, 220, 245, 255].map(refineMaskValue)
    expect(values).toEqual([...values].sort((a, b) => a - b))
  })
})
