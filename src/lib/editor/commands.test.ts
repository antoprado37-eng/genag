import { describe, expect, it } from 'vitest'
import { createDocument, createRectNode, createTextNode } from '../document/factory'
import type { DesignDocument } from '../document/schema'
import { applyCommand, invertCommand } from './commands'
import { History } from './history'

function setup(): { doc: DesignDocument; pageId: string } {
  const doc = createDocument('Prueba', { width: 1080, height: 1080 })
  const page = doc.pages[0]
  if (!page) throw new Error('El documento no tiene página')
  return { doc, pageId: page.id }
}

function applyAndRecord(doc: DesignDocument, history: History, command: Parameters<typeof applyCommand>[1]) {
  const undo = invertCommand(doc, command)
  if (!undo) throw new Error('El comando no tiene inverso')
  history.push({ do: command, undo })
  return applyCommand(doc, command)
}

describe('applyCommand', () => {
  it('agrega un nodo al final', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const node = createTextNode(page)
    const next = applyCommand(doc, { type: 'addNode', pageId, node })

    expect(next.pages[0]!.nodes).toHaveLength(1)
    expect(next.pages[0]!.nodes[0]!.id).toBe(node.id)
    expect(doc.pages[0]!.nodes).toHaveLength(0)
  })

  it('no duplica un nodo con el mismo id', () => {
    const { doc, pageId } = setup()
    const node = createTextNode(doc.pages[0]!)

    const once = applyCommand(doc, { type: 'addNode', pageId, node })
    const twice = applyCommand(once, { type: 'addNode', pageId, node })

    expect(twice.pages[0]!.nodes).toHaveLength(1)
  })

  it('actualiza solo los campos del patch', () => {
    const { doc, pageId } = setup()
    const node = createTextNode(doc.pages[0]!)
    const withNode = applyCommand(doc, { type: 'addNode', pageId, node })

    const moved = applyCommand(withNode, {
      type: 'updateNode',
      pageId,
      nodeId: node.id,
      patch: { x: 10, y: 20 },
    })

    const updated = moved.pages[0]!.nodes[0]!
    expect(updated.x).toBe(10)
    expect(updated.y).toBe(20)
    expect(updated.width).toBe(node.width)
  })

  it('descarta campos que no corresponden al tipo de nodo', () => {
    const { doc, pageId } = setup()
    const node = createTextNode(doc.pages[0]!)
    const withNode = applyCommand(doc, { type: 'addNode', pageId, node })

    const updated = applyCommand(withNode, {
      type: 'updateNode',
      pageId,
      nodeId: node.id,
      patch: { radius: 99 },
    })

    expect(updated.pages[0]!.nodes[0]).not.toHaveProperty('radius')
  })

  it('mueve un nodo de posición', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const a = createRectNode(page)
    const b = createRectNode(page)
    const withNodes = applyCommand(
      applyCommand(doc, { type: 'addNode', pageId, node: a }),
      { type: 'addNode', pageId, node: b },
    )

    const moved = applyCommand(withNodes, {
      type: 'moveNode',
      pageId,
      nodeId: b.id,
      toIndex: 0,
    })

    expect(moved.pages[0]!.nodes.map((n) => n.id)).toEqual([b.id, a.id])
  })

  it('cambia el fondo de la página', () => {
    const { doc, pageId } = setup()
    const command = {
      type: 'setBackground',
      pageId,
      background: '#7c5cff',
      gradient: null,
    } as const

    const inverse = invertCommand(doc, command)
    expect(inverse).not.toBeNull()

    const painted = applyCommand(doc, command)
    expect(painted.pages[0]!.background).toBe('#7c5cff')

    const restored = applyCommand(painted, inverse!)
    expect(restored.pages[0]!.background).toBe('#ffffff')
  })

  it('no registra un fondo igual al actual', () => {
    const { doc, pageId } = setup()
    expect(
      invertCommand(doc, {
        type: 'setBackground',
        pageId,
        background: '#ffffff',
        gradient: null,
      }),
    ).toBeNull()
  })

  it('agrega y quita un degradado', () => {
    const { doc, pageId } = setup()
    const gradient = { from: '#111827', to: '#7c5cff', angle: 135 }
    const added = applyCommand(doc, {
      type: 'setBackground',
      pageId,
      background: '#ffffff',
      gradient,
    })
    expect(added.pages[0]!.gradient).toEqual(gradient)

    const removed = applyCommand(added, {
      type: 'setBackground',
      pageId,
      background: '#ffffff',
      gradient: null,
    })
    expect(removed.pages[0]!.gradient).toBeUndefined()
  })
})

describe('invertCommand', () => {
  it('deshace un agregado', () => {
    const { doc, pageId } = setup()
    const node = createTextNode(doc.pages[0]!)
    const command = { type: 'addNode', pageId, node } as const

    const inverse = invertCommand(doc, command)!
    const after = applyCommand(doc, command)
    const restored = applyCommand(after, inverse)

    expect(restored.pages[0]!.nodes).toHaveLength(0)
  })

  it('deshace una actualización conservando los valores previos', () => {
    const { doc, pageId } = setup()
    const node = createTextNode(doc.pages[0]!)
    const withNode = applyCommand(doc, { type: 'addNode', pageId, node })

    const command = {
      type: 'updateNode',
      pageId,
      nodeId: node.id,
      patch: { x: 500, fill: '#ff0000' },
    } as const

    const inverse = invertCommand(withNode, command)!
    const after = applyCommand(withNode, command)
    const restored = applyCommand(after, inverse)

    const restoredNode = restored.pages[0]!.nodes[0]!
    expect(restoredNode.type).toBe('text')
    if (restoredNode.type !== 'text') throw new Error('Se esperaba un texto')
    expect(restoredNode.x).toBe(node.x)
    expect(restoredNode.fill).toBe(node.fill)
  })

  it('deshace una eliminación devolviendo el nodo a su lugar', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const a = createRectNode(page)
    const b = createRectNode(page)
    const c = createRectNode(page)
    let state = doc
    for (const node of [a, b, c]) state = applyCommand(state, { type: 'addNode', pageId, node })

    const command = { type: 'removeNode', pageId, nodeId: b.id } as const
    const inverse = invertCommand(state, command)!
    const after = applyCommand(state, command)
    const restored = applyCommand(after, inverse)

    expect(restored.pages[0]!.nodes.map((n) => n.id)).toEqual([a.id, b.id, c.id])
  })

  it('no inventa inverso para un nodo inexistente', () => {
    const { doc, pageId } = setup()
    expect(invertCommand(doc, { type: 'removeNode', pageId, nodeId: 'no-existe' })).toBeNull()
  })

  it('reescala los nodos al cambiar el tamaño de la página y lo deshace', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const rect = { ...createRectNode(page), x: 100, y: 50, width: 200, height: 80 }
    const text = {
      ...createTextNode(page, 'Hola'),
      x: 10, y: 20, width: 300, height: 60, fontSize: 50,
    }

    let state = doc
    state = applyCommand(state, { type: 'addNode', pageId, node: rect })
    state = applyCommand(state, { type: 'addNode', pageId, node: text })

    const command = {
      type: 'setPageSize',
      pageId,
      width: page.width * 2,
      height: page.height,
    } as const
    const inverse = invertCommand(state, command)!
    const after = applyCommand(state, command)
    const afterPage = after.pages[0]!
    expect(afterPage.width).toBe(page.width * 2)
    expect(afterPage.height).toBe(page.height)

    const afterRect = afterPage.nodes.find((node) => node.id === rect.id)!
    expect(afterRect).toMatchObject({ x: 200, y: 50, width: 400, height: 80 })

    const afterText = afterPage.nodes.find((node) => node.id === text.id)!
    if (afterText.type !== 'text') throw new Error('Se esperaba un texto')
    expect(afterText.fontSize).toBeCloseTo(50 * Math.SQRT2, 1)

    const restored = applyCommand(after, inverse)
    expect(restored.pages[0]!.width).toBe(page.width)
    expect(restored.pages[0]!.nodes.find((node) => node.id === rect.id)).toMatchObject({
      x: 100,
      width: 200,
    })
    expect(
      invertCommand(state, { type: 'setPageSize', pageId, width: page.width, height: page.height }),
    ).toBeNull()
  })

  it('mantiene intactos los nodos bloqueados al cambiar el tamaño de página', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const locked = { ...createRectNode(page), id: 'locked-scale', locked: true, x: 123, y: 234, width: 321, height: 123 }
    const editable = { ...createRectNode(page), id: 'editable-scale', x: 100, y: 50, width: 200, height: 80 }
    const withNodes = applyCommand(applyCommand(doc, { type: 'addNode', pageId, node: locked }), { type: 'addNode', pageId, node: editable })
    const resized = applyCommand(withNodes, { type: 'setPageSize', pageId, width: 2160, height: 1080 })
    expect(resized.pages[0]!.nodes.find((node) => node.id === locked.id)).toEqual(locked)
    expect(resized.pages[0]!.nodes.find((node) => node.id === editable.id)).toMatchObject({ x: 200, y: 50, width: 400, height: 80 })
  })

  it('agrega y quita páginas, y deshace ambas operaciones', () => {
    const { doc, pageId } = setup()
    const newPage = { id: 'p2', width: 500, height: 700, background: '#ffffff', nodes: [] }

    const add = { type: 'addPage', page: newPage, index: 1 } as const
    const withPage = applyCommand(doc, add)
    expect(withPage.pages).toHaveLength(2)
    expect(withPage.pages[1]).toMatchObject({ id: 'p2', width: 500 })

    const restored = applyCommand(withPage, invertCommand(doc, add)!)
    expect(restored.pages).toHaveLength(1)

    const remove = { type: 'removePage', pageId: 'p2' } as const
    const removed = applyCommand(withPage, remove)
    expect(removed.pages).toHaveLength(1)
    const back = applyCommand(removed, invertCommand(withPage, remove)!)
    expect(back.pages.map((page) => page.id)).toEqual([pageId, 'p2'])

    // Nunca se puede quedar sin páginas.
    expect(invertCommand(doc, { type: 'removePage', pageId })).toBeNull()
    expect(applyCommand(doc, { type: 'removePage', pageId }).pages).toHaveLength(1)
  })

  it('mueve una página de lugar y lo deshace', () => {
    const { doc, pageId } = setup()
    const second = { id: 'p2', width: 500, height: 500, background: '#ffffff', nodes: [] }
    const third = { id: 'p3', width: 500, height: 500, background: '#ffffff', nodes: [] }
    let state = applyCommand(doc, { type: 'addPage', page: second })
    state = applyCommand(state, { type: 'addPage', page: third })

    const move = { type: 'movePage', pageId: 'p3', toIndex: 0 } as const
    const moved = applyCommand(state, move)
    expect(moved.pages.map((page) => page.id)).toEqual(['p3', pageId, 'p2'])

    const back = applyCommand(moved, invertCommand(state, move)!)
    expect(back.pages.map((page) => page.id)).toEqual([pageId, 'p2', 'p3'])
    expect(invertCommand(state, { type: 'movePage', pageId: 'p2', toIndex: 1 })).toBeNull()
  })

  it('mueve y escala los hijos al transformar un grupo', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const childA = { ...createRectNode(page), id: 'a', x: 100, y: 100, width: 100, height: 100 }
    const childB = { ...createRectNode(page), id: 'b', x: 300, y: 100, width: 100, height: 100 }
    const group = {
      id: 'g1',
      type: 'group' as const,
      x: 100, y: 100, width: 300, height: 100, rotation: 0, opacity: 1,
      locked: false, visible: true, children: [childA, childB],
    }
    let state = applyCommand(doc, { type: 'addNode', pageId, node: group })

    const moved = applyCommand(state, {
      type: 'updateNode', pageId, nodeId: 'g1', patch: { x: 200 },
    })
    const g2 = moved.pages[0]!.nodes[0]!
    if (g2.type !== 'group') throw new Error('Se esperaba un grupo')
    expect(g2.children.map((child) => child.x)).toEqual([200, 400])

    const scalePatch = { type: 'updateNode', pageId, nodeId: 'g1', patch: { width: 600 } } as const
    const scaled = applyCommand(moved, scalePatch)
    const g3 = scaled.pages[0]!.nodes[0]!
    if (g3.type !== 'group') throw new Error('Se esperaba un grupo')
    expect(g3.children.map((child) => child.x)).toEqual([200, 600])
    expect(g3.children.map((child) => child.width)).toEqual([200, 200])

    const back = applyCommand(scaled, invertCommand(moved, scalePatch)!)
    const g4 = back.pages[0]!.nodes[0]!
    if (g4.type !== 'group') throw new Error('Se esperaba un grupo')
    expect(g4.width).toBe(300)
    expect(g4.children.map((child) => child.x)).toEqual([200, 400])
  })

  it('no registra reordenamientos que no cambian nada', () => {
    const { doc, pageId } = setup()
    const node = createTextNode(doc.pages[0]!)
    const withNode = applyCommand(doc, { type: 'addNode', pageId, node })

    expect(invertCommand(withNode, { type: 'moveNode', pageId, nodeId: node.id, toIndex: 0 })).toBeNull()
  })
})

describe('History', () => {
  it('deshace y rehace en orden', () => {
    const { doc, pageId } = setup()
    const history = new History()
    const page = doc.pages[0]!
    const a = createTextNode(page)
    const b = createTextNode(page)

    let state = applyAndRecord(doc, history, { type: 'addNode', pageId, node: a })
    state = applyAndRecord(state, history, { type: 'addNode', pageId, node: b })

    state = applyCommand(state, history.undo()!)
    expect(state.pages[0]!.nodes).toHaveLength(1)

    state = applyCommand(state, history.undo()!)
    expect(state.pages[0]!.nodes).toHaveLength(0)
    expect(history.canUndo).toBe(false)

    state = applyCommand(state, history.redo()!)
    expect(state.pages[0]!.nodes.map((n) => n.id)).toEqual([a.id])

    state = applyCommand(state, history.redo()!)
    expect(state.pages[0]!.nodes.map((n) => n.id)).toEqual([a.id, b.id])
    expect(history.canRedo).toBe(false)
  })

  it('descarta la rama futura al aplicar un comando nuevo', () => {
    const { doc, pageId } = setup()
    const history = new History()
    const page = doc.pages[0]!

    let state = applyAndRecord(doc, history, { type: 'addNode', pageId, node: createTextNode(page) })
    state = applyCommand(state, history.undo()!)
    expect(history.canRedo).toBe(true)

    state = applyAndRecord(state, history, { type: 'addNode', pageId, node: createTextNode(page) })

    expect(history.canRedo).toBe(false)
    expect(state.pages[0]!.nodes).toHaveLength(1)
  })

  it('respeta el límite de entradas', () => {
    const { doc, pageId } = setup()
    const history = new History(2)
    const page = doc.pages[0]!
    let state = doc

    for (let i = 0; i < 5; i += 1) {
      state = applyAndRecord(state, history, { type: 'addNode', pageId, node: createTextNode(page) })
    }

    expect(history.depth).toBe(2)
    expect(state.pages[0]!.nodes).toHaveLength(5)
  })

  it('no devuelve comandos cuando está vacío', () => {
    const history = new History()
    expect(history.undo()).toBeNull()
    expect(history.redo()).toBeNull()
  })
})

describe('batch', () => {
  it('aplica varias acciones y las deshace juntas restaurando el documento exacto', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const history = new History()
    const text = createTextNode(page, 'Hola')
    const rect = createRectNode(page)
    const batch = {
      type: 'batch',
      commands: [
        { type: 'setBackground', pageId, background: '#14101f', gradient: null },
        { type: 'addNode', pageId, node: text },
        { type: 'addNode', pageId, node: rect },
        { type: 'updateNode', pageId, nodeId: text.id, patch: { x: 10, fill: '#ff0000' } },
        { type: 'moveNode', pageId, nodeId: rect.id, toIndex: 0 },
      ],
    } as const

    const applied = applyAndRecord(doc, history, batch)
    expect(applied.pages[0]!.background).toBe('#14101f')
    expect(applied.pages[0]!.nodes.map((n) => n.id)).toEqual([rect.id, text.id])
    expect(applied.pages[0]!.nodes[1]).toMatchObject({ x: 10, fill: '#ff0000' })
    expect(history.depth).toBe(1)

    // Ctrl+Z: todo el lote se deshace en un paso, documento idéntico.
    const undone = applyCommand(applied, history.undo()!)
    expect(undone).toEqual(doc)
    expect(history.canRedo).toBe(true)

    // Ctrl+Y: el lote vuelve a aplicarse completo.
    const redone = applyCommand(undone, history.redo()!)
    expect(redone).toEqual(applied)
  })

  it('invierte en orden contrario (agregar y borrar el mismo nodo en un lote)', () => {
    const { doc, pageId } = setup()
    const node = createRectNode(doc.pages[0]!)
    const batch = {
      type: 'batch',
      commands: [
        { type: 'addNode', pageId, node },
        { type: 'updateNode', pageId, nodeId: node.id, patch: { x: 42 } },
        { type: 'removeNode', pageId, nodeId: node.id },
      ],
    } as const

    const applied = applyCommand(doc, batch)
    expect(applied).toEqual(doc)

    const inverse = invertCommand(doc, batch)
    expect(inverse).not.toBeNull()
    const afterUndo = applyCommand(applied, inverse!)
    expect(afterUndo).toEqual(doc)
  })

  it('un lote vacío o sin efecto no genera historial', () => {
    const { doc, pageId } = setup()
    expect(invertCommand(doc, { type: 'batch', commands: [] })).toBeNull()
    expect(
      invertCommand(doc, {
        type: 'batch',
        commands: [{ type: 'updateNode', pageId, nodeId: 'inexistente', patch: { x: 1 } }],
      }),
    ).toBeNull()
    expect(applyCommand(doc, { type: 'batch', commands: [] })).toEqual(doc)
  })
})


describe('protección de nodos bloqueados en el bus de comandos', () => {
  it('permite desbloquear un nodo sin permitir modificarlo en la misma acción', () => {
    const { doc, pageId } = setup()
    const locked = { ...createRectNode(doc.pages[0]!), id: 'locked', locked: true }
    const state = applyCommand(doc, { type: 'addNode', pageId, node: locked })

    const unlock = { type: 'updateNode', pageId, nodeId: locked.id, patch: { locked: false } } as const
    const inverse = invertCommand(state, unlock)
    expect(inverse).not.toBeNull()
    const unlocked = applyCommand(state, unlock)
    expect(unlocked.pages[0]!.nodes[0]!.locked).toBe(false)
    expect(applyCommand(unlocked, inverse!).pages[0]!.nodes[0]!.locked).toBe(true)

    const forbidden = applyCommand(state, {
      type: 'updateNode', pageId, nodeId: locked.id, patch: { locked: false, x: 999 },
    })
    expect(forbidden.pages[0]!.nodes[0]!).toMatchObject({ locked: true, x: locked.x })
  })

  it('rechaza actualizar, eliminar o reordenar un nodo bloqueado', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const locked = { ...createRectNode(page), id: 'locked', locked: true }
    const other = { ...createRectNode(page), id: 'other' }
    let state = applyCommand(doc, { type: 'addNode', pageId, node: locked })
    state = applyCommand(state, { type: 'addNode', pageId, node: other })

    const update = { type: 'updateNode', pageId, nodeId: locked.id, patch: { x: 123 } } as const
    const remove = { type: 'removeNode', pageId, nodeId: locked.id } as const
    const move = { type: 'moveNode', pageId, nodeId: locked.id, toIndex: 1 } as const

    expect(invertCommand(state, update)).toBeNull()
    expect(invertCommand(state, remove)).toBeNull()
    expect(invertCommand(state, move)).toBeNull()

    const afterUpdate = applyCommand(state, update)
    expect(afterUpdate.pages[0]!.nodes[0]!.x).toBe(locked.x)
    const afterRemove = applyCommand(state, remove)
    expect(afterRemove.pages[0]!.nodes.map((node) => node.id)).toEqual(['locked', 'other'])
    const afterMove = applyCommand(state, move)
    expect(afterMove.pages[0]!.nodes.map((node) => node.id)).toEqual(['locked', 'other'])
  })
})


describe('bloqueo dentro de grupos', () => {
  it('mantiene quietos los hijos bloqueados al transformar el grupo', () => {
    const { doc, pageId } = setup()
    const page = doc.pages[0]!
    const fixed = { ...createRectNode(page), id: 'fixed-child', x: 100, y: 100, locked: true }
    const movable = { ...createRectNode(page), id: 'movable-child', x: 300, y: 100 }
    const group = {
      id: 'group-with-lock',
      type: 'group' as const,
      x: 100, y: 100, width: 300, height: 100, rotation: 0, opacity: 1,
      locked: false, visible: true, children: [fixed, movable],
    }
    const withGroup = applyCommand(doc, { type: 'addNode', pageId, node: group })
    const moved = applyCommand(withGroup, {
      type: 'updateNode', pageId, nodeId: group.id, patch: { x: 200 },
    })
    const result = moved.pages[0]!.nodes[0]!
    if (result.type !== 'group') throw new Error('Se esperaba un grupo')
    expect(result.children.find((node) => node.id === fixed.id)).toMatchObject({ x: 100, y: 100, locked: true })
    expect(result.children.find((node) => node.id === movable.id)!.x).toBe(400)
  })
})
