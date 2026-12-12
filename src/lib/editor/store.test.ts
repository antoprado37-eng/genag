import { describe, expect, it } from 'vitest'
import type { SceneNode } from '../document/schema'
import { distributePatches } from './store'

function rect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  locked = false,
): SceneNode {
  return {
    id,
    type: 'rect',
    x,
    y,
    width,
    height,
    rotation: 0,
    opacity: 1,
    locked,
    visible: true,
    fill: '#000000',
    stroke: '#000000',
    strokeWidth: 0,
    radius: 0,
  }
}

describe('distribuir selección', () => {
  it('reparte horizontalmente con el mismo espacio entre elementos', () => {
    const patches = distributePatches(
      [rect('c', 3000, 0, 200, 50), rect('a', 0, 0, 100, 50), rect('b', 500, 0, 100, 50)],
      'horizontal',
    )

    // Caja de 0 a 3200, anchos 100+100+200: huecos de 1400.
    expect(patches).toEqual([
      { nodeId: 'a', patch: { x: 0 } },
      { nodeId: 'b', patch: { x: 1500 } },
      { nodeId: 'c', patch: { x: 3000 } },
    ])
  })

  it('reparte verticalmente usando el alto de cada elemento', () => {
    const patches = distributePatches(
      [rect('a', 0, 0, 50, 100), rect('b', 0, 900, 50, 200), rect('c', 0, 2000, 50, 100)],
      'vertical',
    )

    expect(patches.map((patch) => patch.patch)).toEqual([{ y: 0 }, { y: 950 }, { y: 2000 }])
  })

  it('no mueve bloqueados y necesita al menos tres elementos libres', () => {
    const nodes = [
      rect('a', 0, 0, 100, 50),
      rect('bloqueado', 400, 0, 100, 50, true),
      rect('b', 1000, 0, 100, 50),
    ]
    expect(distributePatches(nodes, 'horizontal')).toEqual([])

    const withThird = distributePatches(
      [...nodes, rect('c', 3000, 0, 100, 50)],
      'horizontal',
    )
    expect(withThird.map((patch) => patch.nodeId)).toEqual(['a', 'b', 'c'])
  })
})
