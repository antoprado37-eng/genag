import { describe, expect, it } from 'vitest'
import type { DesignDocument, SceneNode } from '../document/schema'
import { distributePatches, textReplacementPatches, useEditorStore } from './store'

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

function textNode(id: string, text: string): SceneNode {
  return {
    id,
    type: 'text',
    x: 0,
    y: 0,
    width: 200,
    height: 50,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    text,
    fontSize: 32,
    fontFamily: 'Arial, sans-serif',
    fontStyle: 'normal',
    fontWeight: 400,
    textAlign: 'left',
    lineHeight: 1.2,
    fill: '#000000',
    stroke: '#000000',
    strokeWidth: 0,
    shadow: null,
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

  it('reemplaza un texto en todos los nodos que lo contienen', () => {
    const patches = textReplacementPatches(
      [
        textNode('a', 'Mi marca es Genag'),
        rect('b', 0, 0, 10, 10),
        textNode('c', 'Genag y Genag'),
        textNode('d', 'Sin la palabra'),
      ],
      'Genag',
      'Estudio',
    )

    expect(patches).toEqual([
      { nodeId: 'a', patch: { text: 'Mi marca es Estudio' } },
      { nodeId: 'c', patch: { text: 'Estudio y Estudio' } },
    ])
    expect(textReplacementPatches([textNode('a', 'Hola')], '', 'X')).toEqual([])
    expect(textReplacementPatches([textNode('a', 'Hola')], 'Hola', 'Hola')).toEqual([])
  })
})


describe('actualizaciones asíncronas por nodo', () => {
  it('actualiza el nodo original aunque haya cambiado la selección', () => {
    const doc: DesignDocument = {
      version: 1,
      id: 'doc',
      name: 'Prueba',
      pages: [{
        id: 'page-a',
        width: 500,
        height: 500,
        background: '#ffffff',
        nodes: [rect('foto-original', 0, 0, 100, 100), rect('otra-foto', 120, 0, 100, 100)],
      }],
    }
    useEditorStore.getState().init(doc)
    useEditorStore.getState().select(['otra-foto'])

    useEditorStore.getState().patchNodeById('page-a', 'foto-original', { x: 42 })

    const nodes = useEditorStore.getState().doc.pages[0]!.nodes
    expect(nodes.find((node) => node.id === 'foto-original')?.x).toBe(42)
    expect(nodes.find((node) => node.id === 'otra-foto')?.x).toBe(120)
  })

  it('deshace todos los cambios de una selección múltiple en un solo paso', () => {
    const doc: DesignDocument = {
      version: 1,
      id: 'doc',
      name: 'Prueba',
      pages: [{
        id: 'page-a',
        width: 500,
        height: 500,
        background: '#ffffff',
        nodes: [rect('a', 0, 0, 100, 100), rect('b', 120, 0, 100, 100)],
      }],
    }
    useEditorStore.getState().init(doc)
    useEditorStore.getState().select(['a', 'b'])
    useEditorStore.getState().patchSelection({ opacity: 0.4 })

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.opacity)).toEqual([0.4, 0.4])
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.opacity)).toEqual([1, 1])
    expect(useEditorStore.getState().canUndo).toBe(false)
  })

  it('ignora un nodo que ya no existe', () => {
    const doc: DesignDocument = {
      version: 1,
      id: 'doc',
      name: 'Prueba',
      pages: [{
        id: 'page-a',
        width: 500,
        height: 500,
        background: '#ffffff',
        nodes: [rect('foto', 0, 0, 100, 100)],
      }],
    }
    useEditorStore.getState().init(doc)

    useEditorStore.getState().patchNodeById('page-a', 'eliminado', { x: 42 })

    expect(useEditorStore.getState().doc.pages[0]!.nodes[0]!.x).toBe(0)
  })
})


describe('acciones múltiples con historial atómico', () => {
  const makeDoc = (): DesignDocument => ({
    version: 1,
    id: 'doc-atomic',
    name: 'Prueba',
    pages: [{
      id: 'page-atomic',
      width: 500,
      height: 500,
      background: '#ffffff',
      nodes: [rect('a', 10, 10, 40, 40), rect('b', 100, 10, 40, 40)],
    }],
  })

  it('elimina varios elementos con una sola acción de deshacer', () => {
    useEditorStore.getState().init(makeDoc())
    useEditorStore.getState().select(['a', 'b'])
    useEditorStore.getState().deleteSelection()

    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(0)
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b'])
    expect(useEditorStore.getState().canUndo).toBe(false)
  })

  it('no modifica elementos bloqueados desde el panel ni desde tareas asíncronas', () => {
    const doc = makeDoc()
    doc.pages[0]!.nodes[1]!.locked = true
    useEditorStore.getState().init(doc)
    useEditorStore.getState().select(['a', 'b'])

    useEditorStore.getState().patchSelection({ opacity: 0.25 })
    useEditorStore.getState().patchNodeById('page-atomic', 'b', { opacity: 0.1 })

    const nodes = useEditorStore.getState().doc.pages[0]!.nodes
    expect(nodes.find((node) => node.id === 'a')!.opacity).toBe(0.25)
    expect(nodes.find((node) => node.id === 'b')!.opacity).toBe(1)
  })

  it('no elimina, duplica ni corta elementos bloqueados', () => {
    const doc = makeDoc()
    doc.pages[0]!.nodes[1]!.locked = true
    useEditorStore.getState().init(doc)
    useEditorStore.getState().select(['a', 'b'])

    useEditorStore.getState().deleteSelection()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['b'])
    expect(useEditorStore.getState().doc.pages[0]!.nodes[0]!.locked).toBe(true)

    useEditorStore.getState().select(['b'])
    useEditorStore.getState().duplicateSelection()
    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(1)

    useEditorStore.getState().cutSelection()
    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(1)
    expect(useEditorStore.getState().doc.pages[0]!.nodes[0]!.id).toBe('b')
  })

  it('duplica varios elementos con una sola acción de deshacer', () => {
    useEditorStore.getState().init(makeDoc())
    useEditorStore.getState().select(['a', 'b'])
    useEditorStore.getState().duplicateSelection()

    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(4)
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b'])
    expect(useEditorStore.getState().canUndo).toBe(false)
  })

  it('pega varios elementos con una sola acción de deshacer', () => {
    useEditorStore.getState().init(makeDoc())
    useEditorStore.getState().select(['a', 'b'])
    useEditorStore.getState().copySelection()
    useEditorStore.getState().pasteClipboard()

    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(4)
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b'])
    expect(useEditorStore.getState().canUndo).toBe(false)
  })

  it('agrupa y desagrupa con una sola acción de deshacer cada vez', () => {
    useEditorStore.getState().init(makeDoc())
    useEditorStore.getState().select(['a', 'b'])
    useEditorStore.getState().groupSelection()

    const grouped = useEditorStore.getState().doc.pages[0]!.nodes
    expect(grouped).toHaveLength(1)
    expect(grouped[0]!.type).toBe('group')

    useEditorStore.getState().ungroupSelection()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b'])
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(1)
    expect(useEditorStore.getState().doc.pages[0]!.nodes[0]!.type).toBe('group')
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b'])
    expect(useEditorStore.getState().canUndo).toBe(false)
  })

  it('no desagrupa un grupo bloqueado ni duplica sus hijos', () => {
    useEditorStore.getState().init(makeDoc())
    useEditorStore.getState().select(['a', 'b'])
    useEditorStore.getState().groupSelection()
    const group = useEditorStore.getState().doc.pages[0]!.nodes[0]!
    useEditorStore.getState().run({ type: 'updateNode', pageId: 'page-atomic', nodeId: group.id, patch: { locked: true } })
    useEditorStore.getState().select([group.id])
    useEditorStore.getState().ungroupSelection()
    const nodes = useEditorStore.getState().doc.pages[0]!.nodes
    expect(nodes).toHaveLength(1)
    expect(nodes[0]).toMatchObject({ id: group.id, type: 'group', locked: true })
  })
})


describe('orden de capas en selección múltiple', () => {
  const makeLayerDoc = (): DesignDocument => ({
    version: 1,
    id: 'doc-layers',
    name: 'Capas',
    pages: [{
      id: 'page-layers',
      width: 500,
      height: 500,
      background: '#ffffff',
      nodes: [
        rect('a', 0, 0, 20, 20),
        rect('b', 30, 0, 20, 20),
        rect('c', 60, 0, 20, 20),
        rect('d', 90, 0, 20, 20),
      ],
    }],
  })

  it('lleva todos los seleccionados al frente y lo deshace en un paso', () => {
    useEditorStore.getState().init(makeLayerDoc())
    useEditorStore.getState().select(['b', 'c'])
    useEditorStore.getState().moveSelection('front')

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'd', 'b', 'c'])
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(useEditorStore.getState().canUndo).toBe(false)
  })

  it('avanza la selección un nivel sin cambiar su orden interno', () => {
    useEditorStore.getState().init(makeLayerDoc())
    useEditorStore.getState().select(['b', 'c'])
    useEditorStore.getState().moveSelection('forward')

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'd', 'b', 'c'])
  })

  it('retrocede la selección un nivel sin cambiar su orden interno', () => {
    useEditorStore.getState().init(makeLayerDoc())
    useEditorStore.getState().select(['b', 'c'])
    useEditorStore.getState().moveSelection('backward')

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['b', 'c', 'a', 'd'])
  })
})


describe('mover selección con teclado', () => {
  it('mueve varios elementos juntos y los restaura con un solo deshacer', () => {
    const doc: DesignDocument = {
      version: 1,
      id: 'doc-nudge',
      name: 'Teclado',
      pages: [{
        id: 'page-nudge',
        width: 500,
        height: 500,
        background: '#ffffff',
        nodes: [rect('a', 10, 20, 30, 30), rect('b', 60, 70, 30, 30), rect('c', 100, 100, 30, 30, true)],
      }],
    }
    useEditorStore.getState().init(doc)
    useEditorStore.getState().select(['a', 'b', 'c'])
    useEditorStore.getState().nudgeSelection(1, -1, 5)

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => [node.x, node.y])).toEqual([
      [15, 15], [65, 65], [100, 100],
    ])
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => [node.x, node.y])).toEqual([
      [10, 20], [60, 70], [100, 100],
    ])
    expect(useEditorStore.getState().canUndo).toBe(false)
  })
})


describe('cortar selección', () => {
  it('corta varios elementos, permite pegarlos y restaura todo con un solo deshacer', () => {
    const doc: DesignDocument = {
      version: 1,
      id: 'doc-cut',
      name: 'Cortar',
      pages: [{
        id: 'page-cut',
        width: 500,
        height: 500,
        background: '#ffffff',
        nodes: [rect('a', 10, 20, 30, 30), rect('b', 60, 70, 30, 30), rect('c', 100, 100, 30, 30)],
      }],
    }
    useEditorStore.getState().init(doc)
    useEditorStore.getState().select(['a', 'b'])
    useEditorStore.getState().cutSelection()

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['c'])
    expect(useEditorStore.getState().selection).toEqual([])
    expect(useEditorStore.getState().canUndo).toBe(true)

    useEditorStore.getState().pasteClipboard()
    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(3)

    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(1)
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b', 'c'])
    expect(useEditorStore.getState().canUndo).toBe(false)
  })
})


describe('inserción de varios nodos', () => {
  it('agrega un mockup completo con una sola acción de deshacer', () => {
    const doc: DesignDocument = {
      version: 1,
      id: 'doc-mockup',
      name: 'Mockup',
      pages: [{
        id: 'page-mockup',
        width: 900,
        height: 900,
        background: '#ffffff',
        nodes: [],
      }],
    }
    useEditorStore.getState().init(doc)
    useEditorStore.getState().addNodes([
      rect('producto', 0, 0, 300, 500),
      rect('marco', 20, 20, 260, 420),
      rect('diseño', 30, 30, 240, 400),
    ])

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual([
      'producto', 'marco', 'diseño',
    ])
    expect(useEditorStore.getState().selection).toEqual(['diseño'])

    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes).toHaveLength(0)
    expect(useEditorStore.getState().canUndo).toBe(false)
  })
})


describe('protección de capas bloqueadas en orden y reemplazo', () => {
  it('no cambia el orden de una capa bloqueada al mover la selección', () => {
    const locked = rect('b', 30, 0, 20, 20, true)
    const doc: DesignDocument = {
      version: 1,
      id: 'doc-locked-order',
      name: 'Capas bloqueadas',
      pages: [{
        id: 'page-locked-order',
        width: 500,
        height: 500,
        background: '#ffffff',
        nodes: [rect('a', 0, 0, 20, 20), locked, rect('c', 60, 0, 20, 20), rect('d', 90, 0, 20, 20)],
      }],
    }
    useEditorStore.getState().init(doc)
    useEditorStore.getState().select(['b', 'c'])
    useEditorStore.getState().moveSelection('front')

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b', 'd', 'c'])
    expect(useEditorStore.getState().doc.pages[0]!.nodes[1]!.locked).toBe(true)
    useEditorStore.getState().undo()
    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => node.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('no reemplaza texto dentro de elementos bloqueados', () => {
    const lockedText = { ...textNode('locked-text', 'Genag protegido'), locked: true }
    const doc: DesignDocument = {
      version: 1,
      id: 'doc-locked-text',
      name: 'Texto bloqueado',
      pages: [{
        id: 'page-locked-text',
        width: 500,
        height: 500,
        background: '#ffffff',
        nodes: [lockedText, textNode('editable-text', 'Genag editable')],
      }],
    }
    useEditorStore.getState().init(doc)
    useEditorStore.getState().replaceText('Genag', 'GENAG')

    expect(useEditorStore.getState().doc.pages[0]!.nodes.map((node) => (node.type === 'text' ? node.text : ''))).toEqual([
      'Genag protegido',
      'GENAG editable',
    ])
  })
})
