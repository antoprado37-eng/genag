import { describe, expect, it } from 'vitest'
import { parseSvgSize } from './image'

describe('tamaño SVG', () => {
  it('usa width y height cuando están', () => {
    expect(parseSvgSize('<svg width="300" height="200"></svg>')).toEqual({ width: 300, height: 200 })
    expect(parseSvgSize('<svg width="24px" height="24px"></svg>')).toEqual({ width: 24, height: 24 })
  })

  it('cae al viewBox cuando no hay width/height', () => {
    expect(parseSvgSize('<svg viewBox="0 0 100 50"></svg>')).toEqual({ width: 100, height: 50 })
    expect(parseSvgSize('<svg viewBox="-10 -10 40 40"></svg>')).toEqual({ width: 40, height: 40 })
  })

  it('usa 512 por defecto si no hay medidas', () => {
    expect(parseSvgSize('<svg></svg>')).toEqual({ width: 512, height: 512 })
  })
})
