import { describe, expect, it } from 'vitest'
import { coverCropFor, parseSvgSize } from './image'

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

describe('recorte para cubrir un marco', () => {
  it('recorta los costados de una foto ancha en una caja cuadrada', () => {
    expect(coverCropFor(100, 100, 200, 100)).toEqual({ left: 0.25, top: 0, right: 0.25, bottom: 0 })
  })

  it('recorta arriba/abajo de una foto alta en una caja cuadrada', () => {
    expect(coverCropFor(100, 100, 100, 200)).toEqual({ left: 0, top: 0.25, right: 0, bottom: 0.25 })
  })

  it('no recorta nada si las proporciones coinciden', () => {
    expect(coverCropFor(200, 100, 200, 100)).toEqual({ left: 0, top: 0, right: 0, bottom: 0 })
  })
})
