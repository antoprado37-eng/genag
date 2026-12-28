import { create } from 'zustand'
import { cloneNode, createId, createPage } from '../document/factory'
import type { DesignDocument, GroupNode, NodePatch, PageGradient, SceneNode } from '../document/schema'
import { stylePatchOf } from '../document/schema'
import { applyCommand, invertCommand, type Command } from './commands'
import { History } from './history'

export type SaveState = 'inactivo' | 'guardando' | 'guardado' | 'error'

export type AlignEdge = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'

export type DistributeAxis = 'horizontal' | 'vertical'

type EditorState = {
  doc: DesignDocument
  selection: string[]
  /** Último nodo agregado desde un panel: el lienzo lo centra en pantalla. */
  lastAddedNodeId: string | null
  /** Índice de la página que se está editando. */
  activePageIndex: number
  canUndo: boolean
  canRedo: boolean
  saveState: SaveState
  init: (doc: DesignDocument) => void
  run: (command: Command) => void
  undo: () => void
  redo: () => void
  select: (ids: string[]) => void
  patchSelection: (patch: NodePatch) => void
  patchNodeById: (pageId: string, nodeId: string, patch: NodePatch) => void
  addNode: (node: SceneNode) => void
  addNodes: (nodes: SceneNode[]) => void
  setName: (name: string) => void
  deleteSelection: () => void
  duplicateSelection: () => void
  copySelection: () => void
  cutSelection: () => void
  pasteClipboard: () => void
  selectAll: () => void
  moveSelection: (direction: 'front' | 'back' | 'forward' | 'backward') => void
  nudgeSelection: (dx: number, dy: number, step: number) => void
  alignSelection: (edge: AlignEdge) => void
  distributeSelection: (axis: DistributeAxis) => void
  replaceText: (from: string, to: string) => void
  setActivePage: (index: number) => void
  addPage: () => void
  duplicatePage: () => void
  deletePage: () => void
  moveActivePage: (direction: -1 | 1) => void
  groupSelection: () => void
  ungroupSelection: () => void
  setBackground: (color: string, gradient?: PageGradient | null) => void
  setPageSize: (width: number, height: number) => void
  setSaveState: (state: SaveState) => void
  /** Progreso del video que se está grabando (0 a 1), o null si no hay grabación. */
  videoJob: number | null
  setVideoJob: (progress: number | null) => void
  /** Duración en segundos de cada escena (página) en el modo Video. */
  sceneDurations: Record<string, number>
  setSceneDuration: (pageId: string, seconds: number) => void
  /** Música importada para el video (URL de sesión, no se guarda en el doc). */
  videoAudioSrc: string | null
  videoAudioVolume: number
  setVideoAudio: (src: string | null, volume?: number) => void
  /** Modo dibujo libre activo (pincel o borrador), si hay. */
  drawMode: { color: string; width: number; eraser: boolean } | null
  setDrawMode: (mode: { color: string; width: number; eraser: boolean } | null) => void
  /** Estilo copiado de un elemento, listo para aplicar a la selección. */
  styleClipboard: NodePatch | null
  copyStyle: () => void
  applyStyle: () => void
}

const history = new History()

/** Portapapeles interno: guarda copias del documento, no referencias vivas. */
let clipboard: SceneNode[] = []
let pasteCount = 0

function currentPage(doc: DesignDocument, index = 0) {
  const clamped = Math.min(Math.max(index, 0), Math.max(0, doc.pages.length - 1))
  return doc.pages[clamped]
}

/**
 * Calcula posiciones para repartir los nodos con espacios iguales entre el
 * primero y el último. Los bloqueados no se mueven ni se cuentan.
 */
export function distributePatches(
  nodes: SceneNode[],
  axis: DistributeAxis,
): Array<{ nodeId: string; patch: NodePatch }> {
  const movable = nodes.filter((node) => !node.locked)
  if (movable.length < 3) return []

  const horizontal = axis === 'horizontal'
  const sorted = [...movable].sort((a, b) => (horizontal ? a.x - b.x : a.y - b.y))
  const start = Math.min(...sorted.map((node) => (horizontal ? node.x : node.y)))
  const end = Math.max(
    ...sorted.map((node) => (horizontal ? node.x + node.width : node.y + node.height)),
  )
  const total = sorted.reduce((sum, node) => sum + (horizontal ? node.width : node.height), 0)
  const gap = (end - start - total) / (sorted.length - 1)

  let cursor = start
  return sorted.map((node, index) => {
    const size = horizontal ? node.width : node.height
    const position = index === sorted.length - 1 ? end - size : Math.round(cursor)
    cursor += size + gap
    return { nodeId: node.id, patch: horizontal ? { x: position } : { y: position } }
  })
}

/** Estado global del editor. El documento vive acá; Fabric solo lo dibuja. */

/** Parches para reemplazar un texto en todos los nodos de texto dados. */
export function textReplacementPatches(
  nodes: SceneNode[],
  from: string,
  to: string,
): Array<{ nodeId: string; patch: NodePatch }> {
  if (!from) return []
  return nodes.flatMap((node) => {
    if (node.type !== 'text' || !node.text.includes(from)) return []
    const text = node.text.split(from).join(to)
    return text === node.text ? [] : [{ nodeId: node.id, patch: { text } }]
  })
}

export const useEditorStore = create<EditorState>((set, get) => ({
  doc: { version: 1, id: 'vacio', name: 'Sin proyecto', pages: [{ id: 'p0', width: 1080, height: 1080, background: '#ffffff', nodes: [] }] },
  selection: [],
  lastAddedNodeId: null,
  activePageIndex: 0,
  canUndo: false,
  canRedo: false,
  saveState: 'inactivo',
  videoJob: null,
  sceneDurations: {},
  videoAudioSrc: null,
  videoAudioVolume: 1,
  drawMode: null,
  styleClipboard: null,

  init: (doc) => {
    history.clear()
    set({
      doc,
      selection: [],
      lastAddedNodeId: null,
      activePageIndex: 0,
      canUndo: false,
      canRedo: false,
      saveState: 'inactivo',
      videoAudioSrc: null,
      drawMode: null,
      styleClipboard: null,
    })
  },

  run: (command) => {
    const { doc } = get()
    const inverse = invertCommand(doc, command)
    if (!inverse) return
    history.push({ do: command, undo: inverse })
    set({
      doc: applyCommand(doc, command),
      canUndo: history.canUndo,
      canRedo: history.canRedo,
    })
  },

  undo: () => {
    const command = history.undo()
    if (!command) return
    set({
      doc: applyCommand(get().doc, command),
      canUndo: history.canUndo,
      canRedo: history.canRedo,
    })
  },

  redo: () => {
    const command = history.redo()
    if (!command) return
    set({
      doc: applyCommand(get().doc, command),
      canUndo: history.canUndo,
      canRedo: history.canRedo,
    })
  },

  select: (ids) => {
    const { selection } = get()
    if (selection.length === ids.length && selection.every((id, i) => id === ids[i])) return
    set({ selection: ids })
  },

  patchSelection: (patch) => {
    const { doc, selection, activePageIndex } = get()
    const page = currentPage(doc, activePageIndex)
    if (!page || selection.length === 0) return
    const commands = page.nodes
      .filter((node) => selection.includes(node.id) && !node.locked)
      .map((node) => ({ type: 'updateNode' as const, pageId: page.id, nodeId: node.id, patch }))
    if (commands.length === 0) return
    // Un cambio sobre varios elementos se deshace como una sola acción.
    get().run({ type: 'batch', commands })
  },

  // Las tareas asíncronas deben actualizar el nodo original, no la selección actual.
  patchNodeById: (pageId, nodeId, patch) => {
    const page = get().doc.pages.find((item) => item.id === pageId)
    if (!page || !page.nodes.some((node) => node.id === nodeId && !node.locked)) return
    get().run({ type: 'updateNode', pageId, nodeId, patch })
  },

  addNode: (node) => {
    get().addNodes([node])
  },

  addNodes: (nodes) => {
    const page = currentPage(get().doc, get().activePageIndex)
    if (!page || nodes.length === 0) return
    const commands = nodes.map((node) => ({ type: 'addNode' as const, pageId: page.id, node }))
    get().run({ type: 'batch', commands })
    const last = nodes[nodes.length - 1]!
    set({ selection: [last.id], lastAddedNodeId: last.id })
  },

  setName: (name) => {
    const doc = get().doc
    const trimmed = name.trim().slice(0, 120)
    if (!trimmed || trimmed === doc.name) return
    set({ doc: { ...doc, name: trimmed } })
  },

  deleteSelection: () => {
    const { doc, selection } = get()
    const page = currentPage(doc, get().activePageIndex)
    if (!page || selection.length === 0) return
    const commands = page.nodes
      .filter((node) => selection.includes(node.id) && !node.locked)
      .map((node) => ({ type: 'removeNode' as const, pageId: page.id, nodeId: node.id }))
    if (commands.length === 0) return
    get().run({ type: 'batch', commands })
    set({ selection: [] })
  },

  duplicateSelection: () => {
    const { doc, selection } = get()
    const page = currentPage(doc, get().activePageIndex)
    if (!page || selection.length === 0) return

    const copies = page.nodes
      .filter((node) => selection.includes(node.id) && !node.locked)
      .map((node) => cloneNode(node))
    if (copies.length === 0) return
    get().run({
      type: 'batch',
      commands: copies.map((node) => ({ type: 'addNode' as const, pageId: page.id, node })),
    })
    const created = copies.map((node) => node.id)
    set({ selection: created, lastAddedNodeId: created[created.length - 1]! })
  },

  copySelection: () => {
    const { doc, selection } = get()
    const page = currentPage(doc, get().activePageIndex)
    if (!page || selection.length === 0) return
    clipboard = page.nodes
      .filter((node) => selection.includes(node.id))
      .map((node) => structuredClone(node))
    pasteCount = 0
  },

  cutSelection: () => {
    const { doc, selection, activePageIndex } = get()
    const page = currentPage(doc, activePageIndex)
    if (!page || selection.length === 0) return
    const selected = page.nodes.filter((node) => selection.includes(node.id) && !node.locked)
    if (selected.length === 0) return
    clipboard = selected.map((node) => structuredClone(node))
    pasteCount = 0
    get().run({
      type: 'batch',
      commands: selected.map((node) => ({
        type: 'removeNode' as const,
        pageId: page.id,
        nodeId: node.id,
      })),
    })
    set({ selection: [] })
  },

  pasteClipboard: () => {
    if (clipboard.length === 0) return
    const { doc } = get()
    const page = currentPage(doc, get().activePageIndex)
    if (!page) return

    pasteCount += 1
    const offset = 24 * pasteCount
    const copies = clipboard.map((source) => {
      const copy = cloneNode(source, offset)
      copy.x = Math.min(page.width - copy.width, Math.max(0, copy.x))
      copy.y = Math.min(page.height - copy.height, Math.max(0, copy.y))
      return copy
    })
    if (copies.length === 0) return
    get().run({
      type: 'batch',
      commands: copies.map((node) => ({ type: 'addNode' as const, pageId: page.id, node })),
    })
    const created = copies.map((node) => node.id)
    set({ selection: created, lastAddedNodeId: created[created.length - 1]! })
  },

  copyStyle: () => {
    const { doc, selection } = get()
    const page = currentPage(doc, get().activePageIndex)
    if (!page || selection.length !== 1) return
    const node = page.nodes.find((candidate) => candidate.id === selection[0])
    if (!node) return
    const patch = stylePatchOf(node)
    set({ styleClipboard: Object.keys(patch).length > 0 ? structuredClone(patch) : null })
  },

  applyStyle: () => {
    const { styleClipboard } = get()
    if (!styleClipboard) return
    get().patchSelection(structuredClone(styleClipboard))
  },

  selectAll: () => {
    const page = currentPage(get().doc, get().activePageIndex)
    if (!page) return
    set({ selection: page.nodes.filter((node) => node.visible).map((node) => node.id) })
  },

  moveSelection: (direction) => {
    const { doc, selection } = get()
    const page = currentPage(doc, get().activePageIndex)
    if (!page || selection.length === 0) return

    // Simula el reordenamiento antes de emitir comandos; las capas bloqueadas
    // permanecen exactamente en su posición.
    const nodes = [...page.nodes]
    const selected = new Set(
      nodes.filter((node) => selection.includes(node.id) && !node.locked).map((node) => node.id),
    )
    if (selected.size === 0) return

    const commands: Command[] = []
    const move = (nodeId: string, toIndex: number) => {
      const fromIndex = nodes.findIndex((node) => node.id === nodeId)
      if (fromIndex < 0 || fromIndex === toIndex) return
      const node = nodes[fromIndex]!
      if (node.locked) return
      nodes.splice(fromIndex, 1)
      nodes.splice(toIndex, 0, node)
      commands.push({ type: 'moveNode', pageId: page.id, nodeId, toIndex })
    }

    const orderedSelected = nodes.filter((node) => selected.has(node.id)).map((node) => node.id)
    if (direction === 'front') {
      for (const id of orderedSelected) move(id, nodes.length - 1)
    } else if (direction === 'back') {
      for (const id of [...orderedSelected].reverse()) move(id, 0)
    } else if (direction === 'forward') {
      for (const id of [...orderedSelected].reverse()) {
        const index = nodes.findIndex((node) => node.id === id)
        const next = nodes[index + 1]
        if (next && !next.locked && !selected.has(next.id)) move(id, index + 1)
      }
    } else {
      for (const id of orderedSelected) {
        const index = nodes.findIndex((node) => node.id === id)
        const previous = nodes[index - 1]
        if (previous && !previous.locked && !selected.has(previous.id)) move(id, index - 1)
      }
    }
    if (commands.length > 0) get().run({ type: 'batch', commands })
  },

  nudgeSelection: (dx, dy, step) => {
    const { doc, selection, activePageIndex } = get()
    const page = currentPage(doc, activePageIndex)
    if (!page || selection.length === 0 || !Number.isFinite(dx + dy + step) || step <= 0) return
    const commands = page.nodes
      .filter((node) => selection.includes(node.id) && !node.locked)
      .map((node) => ({
        type: 'updateNode' as const,
        pageId: page.id,
        nodeId: node.id,
        patch: { x: node.x + dx * step, y: node.y + dy * step },
      }))
    if (commands.length > 0) get().run({ type: 'batch', commands })
  },

  alignSelection: (edge) => {
    const { doc, selection } = get()
    const page = currentPage(doc, get().activePageIndex)
    if (!page || selection.length === 0) return

    const selected = page.nodes.filter((node) => selection.includes(node.id))

    // Con varios elementos, alineamos contra el grupo (como Canva). Con uno
    // solo, contra la página.
    const box =
      selected.length > 1
        ? {
            x: Math.min(...selected.map((node) => node.x)),
            y: Math.min(...selected.map((node) => node.y)),
            right: Math.max(...selected.map((node) => node.x + node.width)),
            bottom: Math.max(...selected.map((node) => node.y + node.height)),
          }
        : { x: 0, y: 0, right: page.width, bottom: page.height }

    const commands = selected
      .filter((node) => !node.locked)
      .map((node) => {
        const patch =
          edge === 'left'
            ? { x: box.x }
            : edge === 'center'
              ? { x: Math.round((box.x + box.right - node.width) / 2) }
              : edge === 'right'
                ? { x: box.right - node.width }
                : edge === 'top'
                  ? { y: box.y }
                  : edge === 'middle'
                    ? { y: Math.round((box.y + box.bottom - node.height) / 2) }
                    : { y: box.bottom - node.height }
        return { type: 'updateNode' as const, pageId: page.id, nodeId: node.id, patch }
      })
    if (commands.length > 0) get().run({ type: 'batch', commands })
  },

  distributeSelection: (axis) => {
    const { doc, selection } = get()
    const page = currentPage(doc, get().activePageIndex)
    if (!page || selection.length < 3) return
    const selected = page.nodes.filter((node) => selection.includes(node.id))
    const commands = distributePatches(selected, axis).map(({ nodeId, patch }) => ({
      type: 'updateNode' as const,
      pageId: page.id,
      nodeId,
      patch,
    }))
    if (commands.length > 0) get().run({ type: 'batch', commands })
  },

  replaceText: (from, to) => {
    const page = currentPage(get().doc, get().activePageIndex)
    if (!page) return
    const editableNodes = page.nodes.filter((node) => !node.locked)
    const commands = textReplacementPatches(editableNodes, from, to).map(({ nodeId, patch }) => ({
      type: 'updateNode' as const,
      pageId: page.id,
      nodeId,
      patch,
    }))
    if (commands.length > 0) get().run({ type: 'batch', commands })
  },

  setSaveState: (saveState) => set({ saveState }),

  setVideoJob: (videoJob) => set({ videoJob }),

  setSceneDuration: (pageId, seconds) =>
    set((state) => ({
      sceneDurations: {
        ...state.sceneDurations,
        [pageId]: Math.min(15, Math.max(1, Math.round(seconds * 2) / 2)),
      },
    })),

  setVideoAudio: (videoAudioSrc, volume) =>
    set((state) => ({
      videoAudioSrc,
      videoAudioVolume:
        volume !== undefined ? Math.min(1, Math.max(0, volume)) : state.videoAudioVolume,
    })),

  setDrawMode: (drawMode) => set({ drawMode }),

  setBackground: (color, gradient = null) => {
    const page = currentPage(get().doc, get().activePageIndex)
    if (!page) return
    get().run({ type: 'setBackground', pageId: page.id, background: color, gradient })
  },

  setPageSize: (width, height) => {
    const page = currentPage(get().doc, get().activePageIndex)
    if (!page) return
    get().run({ type: 'setPageSize', pageId: page.id, width, height })
  },

  setActivePage: (index) => {
    const { doc, activePageIndex } = get()
    const clamped = Math.min(Math.max(index, 0), Math.max(0, doc.pages.length - 1))
    if (clamped === activePageIndex) return
    set({ activePageIndex: clamped, selection: [] })
  },

  addPage: () => {
    const { doc, activePageIndex } = get()
    const current = currentPage(doc, activePageIndex)
    if (!current || doc.pages.length >= 20) return
    const page = { ...createPage(current), background: current.background, gradient: current.gradient }
    const index = Math.min(activePageIndex + 1, doc.pages.length)
    get().run({ type: 'addPage', page, index })
    set({ activePageIndex: index, selection: [] })
  },

  duplicatePage: () => {
    const { doc, activePageIndex } = get()
    const current = currentPage(doc, activePageIndex)
    if (!current || doc.pages.length >= 20) return
    const page = {
      ...current,
      id: createId('p'),
      nodes: current.nodes.map((node) => cloneNode(node, 0)),
    }
    const index = Math.min(activePageIndex + 1, doc.pages.length)
    get().run({ type: 'addPage', page, index })
    set({ activePageIndex: index, selection: [] })
  },

  deletePage: () => {
    const { doc, activePageIndex } = get()
    const current = currentPage(doc, activePageIndex)
    if (!current || doc.pages.length <= 1) return
    get().run({ type: 'removePage', pageId: current.id })
    set({
      activePageIndex: Math.min(activePageIndex, doc.pages.length - 2),
      selection: [],
    })
  },

  moveActivePage: (direction) => {
    const { doc, activePageIndex } = get()
    const current = currentPage(doc, activePageIndex)
    if (!current) return
    const from = doc.pages.findIndex((page) => page.id === current.id)
    const to = Math.min(Math.max(from + direction, 0), doc.pages.length - 1)
    if (to === from) return
    get().run({ type: 'movePage', pageId: current.id, toIndex: to })
    set({ activePageIndex: to })
  },

  groupSelection: () => {
    const { doc, selection, activePageIndex } = get()
    const page = currentPage(doc, activePageIndex)
    if (!page || selection.length < 2) return
    const selected = page.nodes.filter((node) => selection.includes(node.id) && !node.locked)
    if (selected.length < 2) return

    const firstIndex = Math.min(...selected.map((node) => page.nodes.indexOf(node)))
    const group: GroupNode = {
      id: createId('g'),
      type: 'group',
      x: Math.min(...selected.map((node) => node.x)),
      y: Math.min(...selected.map((node) => node.y)),
      width: Math.max(...selected.map((node) => node.x + node.width)) - Math.min(...selected.map((node) => node.x)),
      height: Math.max(...selected.map((node) => node.y + node.height)) - Math.min(...selected.map((node) => node.y)),
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      children: selected.map((node) => structuredClone(node)),
    }

    const commands: Command[] = [
      ...selected.map((node) => ({ type: 'removeNode' as const, pageId: page.id, nodeId: node.id })),
      { type: 'addNode', pageId: page.id, node: group, index: firstIndex },
    ]
    get().run({ type: 'batch', commands })
    set({ selection: [group.id] })
  },

  ungroupSelection: () => {
    const { doc, selection, activePageIndex } = get()
    const page = currentPage(doc, activePageIndex)
    if (!page || selection.length !== 1) return
    const group = page.nodes.find((node) => node.id === selection[0])
    if (!group || group.type !== 'group' || group.locked) return
    const index = page.nodes.indexOf(group)

    const commands: Command[] = [
      ...group.children.map((child, childIndex) => ({
        type: 'addNode' as const,
        pageId: page.id,
        node: structuredClone(child),
        index: index + childIndex,
      })),
      { type: 'removeNode', pageId: page.id, nodeId: group.id },
    ]
    get().run({ type: 'batch', commands })
    set({ selection: group.children.map((child) => child.id) })
  },
}))

export function useSelectedNode(): SceneNode | null {
  return useEditorStore((state) => {
    if (state.selection.length !== 1) return null
    const page = state.doc.pages[state.activePageIndex] ?? state.doc.pages[0]
    if (!page) return null
    return page.nodes.find((node) => node.id === state.selection[0]) ?? null
  })
}
