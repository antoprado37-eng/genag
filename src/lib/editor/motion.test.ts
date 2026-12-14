import { describe, expect, it } from 'vitest'
import type { NodeAnimation, SceneNode } from '../document/schema'
import { createDocument } from '../document/factory'
import { motionAt, motionEndTime, MOTION_PRESETS, REST_MOTION } from './motion'

type Preset = NonNullable<NodeAnimation>['preset']

const animation = (preset: Preset, delay = 0, duration = 0.5): NonNullable<NodeAnimation> => ({
  preset,
  delay,
  duration,
})

describe('animaciones', () => {
  it('deja quieto un elemento sin animación', () => {
    expect(motionAt(undefined, 0)).toEqual(REST_MOTION)
    expect(motionAt(undefined, 4)).toEqual(REST_MOTION)
  })

  it('mantiene oculto al elemento hasta que le toca entrar', () => {
    const rise = animation('rise', 1, 0.5)
    expect(motionAt(rise, 0).opacity).toBe(0)
    expect(motionAt(rise, 0.99).opacity).toBe(0)
    expect(motionAt(rise, 1).opacity).toBe(0)
  })

  it('sube desde abajo: arranca corrido y termina en su lugar', () => {
    const rise = animation('rise', 0, 1)
    const start = motionAt(rise, 0)
    const middle = motionAt(rise, 0.5)
    expect(start.dy).toBeGreaterThan(0)
    expect(middle.dy).toBeGreaterThan(0)
    expect(middle.dy).toBeLessThan(start.dy)
    expect(middle.opacity).toBeGreaterThan(0)
    expect(middle.opacity).toBeLessThan(1)
    expect(motionAt(rise, 1)).toEqual(REST_MOTION)
    expect(motionAt(rise, 9)).toEqual(REST_MOTION)
  })

  it('el pop pasa un poco el tamaño y vuelve a la normalidad', () => {
    const pop = animation('pop', 0, 0.5)
    const scales = [0.1, 0.3, 0.5, 0.7, 0.9].map((p) => motionAt(pop, p * 0.5).scale)
    expect(scales.some((scale) => scale > 1)).toBe(true)
    expect(motionAt(pop, 0.5).scale).toBeCloseTo(1, 5)
    expect(motionAt(pop, 0.5).opacity).toBe(1)
  })

  it('las animaciones en bucle nunca dejan invisible al elemento', () => {
    for (const preset of MOTION_PRESETS.filter((item) => item.kind === 'continuo')) {
      const loop = animation(preset.id)
      for (let time = 0; time <= 6; time += 0.05) {
        const state = motionAt(loop, time)
        expect(state.opacity).toBe(1)
        expect(Number.isFinite(state.dx)).toBe(true)
        expect(Number.isFinite(state.dy)).toBe(true)
        expect(state.scale).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('respeta la espera también en las animaciones en bucle', () => {
    const pulse = animation('pulse', 2)
    expect(motionAt(pulse, 1.5)).toEqual(REST_MOTION)
    expect(motionAt(pulse, 2.1).scale).toBeGreaterThan(1)
  })

  it('calcula cuándo termina de entrar el último elemento', () => {
    const doc = createDocument('Prueba', { width: 1080, height: 1080 })
    const page = doc.pages[0]!
    const nodes = page.nodes as SceneNode[]
    nodes.push(
      { ...node('a'), animation: animation('rise', 0, 0.5) },
      { ...node('b'), animation: animation('fade', 1.2, 0.4) },
      // Oculto: no cuenta para la duración del video.
      { ...node('c'), visible: false, animation: animation('fade', 5, 1) },
    )
    expect(motionEndTime(nodes)).toBeCloseTo(1.6, 5)
    expect(motionEndTime([])).toBe(0)
  })
})

function node(id: string): SceneNode {
  return {
    id,
    type: 'rect',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    fill: '#000000',
    stroke: '#000000',
    strokeWidth: 0,
    radius: 0,
  }
}
