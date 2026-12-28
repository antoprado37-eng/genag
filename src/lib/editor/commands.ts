import {
  sanitizePatch,
  type DesignDocument,
  type GroupNode,
  type NodePatch,
  type Page,
  type PageGradient,
  type SceneNode,
} from '../document/schema'

/**
 * Bus de comandos (ver docs/decisions/0001-modelo-de-documento.md).
 * Toda mutación del documento pasa por acá, incluidas las del asistente de IA.
 * Cada comando sabe cómo deshacerse, así que deshacer/rehacer es gratis.
 */

export type Command =
  | { type: 'addNode'; pageId: string; node: SceneNode; index?: number }
  | { type: 'removeNode'; pageId: string; nodeId: string }
  | { type: 'updateNode'; pageId: string; nodeId: string; patch: NodePatch }
  | { type: 'moveNode'; pageId: string; nodeId: string; toIndex: number }
  | { type: 'addPage'; page: Page; index?: number }
  | { type: 'removePage'; pageId: string }
  | { type: 'movePage'; pageId: string; toIndex: number }
  | { type: 'setPageSize'; pageId: string; width: number; height: number }
  | {
      type: 'setBackground'
      pageId: string
      background: string
      /** null quita el degradado. */
      gradient: PageGradient | null
    }
  /**
   * Lote atómico: varias acciones que se aplican y se deshacen juntas
   * (una sola entrada de historial). Lo usa el asistente de IA para que
   * un pedido completo sea un solo Ctrl+Z.
   */
  | { type: 'batch'; commands: readonly Command[] }

export function findPage(doc: DesignDocument, pageId: string): Page | undefined {
  return doc.pages.find((page) => page.id === pageId)
}

export function findNode(page: Page, nodeId: string): SceneNode | undefined {
  return page.nodes.find((node) => node.id === nodeId)
}

function mapPage(
  doc: DesignDocument,
  pageId: string,
  transform: (page: Page) => Page,
): DesignDocument {
  return {
    ...doc,
    pages: doc.pages.map((page) => (page.id === pageId ? transform(page) : page)),
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function isUnlockOnly(patch: NodePatch): boolean {
  const keys = Object.keys(withoutUndefined(patch))
  return keys.length === 1 && patch.locked === false
}

function withoutUndefined(patch: NodePatch): NodePatch {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) result[key] = value
  }
  return result as NodePatch
}

const round2 = (value: number): number => Math.round(value * 100) / 100

/** Reescala un nodo al cambiar el tamaño de la página. */
function scaleNode(node: SceneNode, sx: number, sy: number): SceneNode {
  if (node.locked) return node
  const fontScale = Math.sqrt(sx * sy)
  const scaled = {
    ...node,
    x: Math.round(node.x * sx),
    y: Math.round(node.y * sy),
    width: Math.max(1, Math.round(node.width * sx)),
    height: Math.max(1, Math.round(node.height * sy)),
  } as SceneNode

  if (scaled.type === 'group') {
    return { ...scaled, children: scaled.children.map((child) => scaleNode(child, sx, sy)) }
  }

  if (scaled.type === 'text') {
    scaled.fontSize = clamp(round2(scaled.fontSize * fontScale), 4, 500)
    if (scaled.letterSpacing !== undefined) {
      scaled.letterSpacing = round2(scaled.letterSpacing * fontScale)
    }
    if (scaled.strokeWidth) scaled.strokeWidth = round2(scaled.strokeWidth * fontScale)
  } else if (scaled.type === 'rect') {
    scaled.radius = Math.round(scaled.radius * Math.min(sx, sy))
    scaled.strokeWidth = round2(scaled.strokeWidth * fontScale)
  } else if (scaled.type === 'ellipse') {
    scaled.strokeWidth = round2(scaled.strokeWidth * fontScale)
  } else if (scaled.type === 'image' && scaled.radius !== undefined) {
    scaled.radius = Math.round(scaled.radius * Math.min(sx, sy))
  }

  if (scaled.shadow) {
    scaled.shadow = {
      color: scaled.shadow.color,
      blur: round2(scaled.shadow.blur * fontScale),
      offsetX: round2(scaled.shadow.offsetX * fontScale),
      offsetY: round2(scaled.shadow.offsetY * fontScale),
    }
  }
  return scaled
}

/**
 * Al mover, escalar, rotar o voltear un grupo, sus hijos se transforman con
 * la misma matriz (alrededor del centro de la caja) para quedar en su lugar.
 */
function transformGroupChildren(group: GroupNode, patch: NodePatch): SceneNode[] {
  const nextX = patch.x ?? group.x
  const nextY = patch.y ?? group.y
  const nextWidth = Math.max(1, patch.width ?? group.width)
  const nextHeight = Math.max(1, patch.height ?? group.height)
  const flipSx = patch.flipX !== undefined && patch.flipX !== group.flipX ? -1 : 1
  const flipSy = patch.flipY !== undefined && patch.flipY !== group.flipY ? -1 : 1
  const sx = (group.width ? nextWidth / group.width : 1) * flipSx
  const sy = (group.height ? nextHeight / group.height : 1) * flipSy
  const dAngle = (patch.rotation ?? group.rotation) - group.rotation
  const radians = (dAngle * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const oldCenter = { x: group.x + group.width / 2, y: group.y + group.height / 2 }
  const newCenter = { x: nextX + nextWidth / 2, y: nextY + nextHeight / 2 }

  const mapPoint = (x: number, y: number) => {
    const rx = (x - oldCenter.x) * sx
    const ry = (y - oldCenter.y) * sy
    return { x: newCenter.x + rx * cos - ry * sin, y: newCenter.y + rx * sin + ry * cos }
  }

  const mapNode = (node: SceneNode): SceneNode => {
    if (node.locked) return node
    const point = mapPoint(node.x, node.y)
    const moved = {
      x: round2(point.x),
      y: round2(point.y),
      width: Math.max(1, round2(node.width * Math.abs(sx))),
      height: Math.max(1, round2(node.height * Math.abs(sy))),
      rotation: round2(node.rotation + dAngle),
    }
    if (node.type === 'group') {
      return { ...node, ...moved, children: node.children.map(mapNode) }
    }
    if (node.type === 'text') {
      return {
        ...node,
        ...moved,
        fontSize: clamp(round2(node.fontSize * Math.sqrt(Math.abs(sx * sy))), 4, 500),
      }
    }
    return { ...node, ...moved }
  }

  return group.children.map(mapNode)
}

/** Aplica un comando y devuelve un documento nuevo. Nunca muta el original. */
export function applyCommand(doc: DesignDocument, command: Command): DesignDocument {
  switch (command.type) {
    case 'batch':
      return command.commands.reduce<DesignDocument>(
        (current, inner) => applyCommand(current, inner),
        doc,
      )

    case 'addNode':
      return mapPage(doc, command.pageId, (page) => {
        if (page.nodes.some((node) => node.id === command.node.id)) return page
        const nodes = page.nodes.slice()
        const index = clamp(command.index ?? nodes.length, 0, nodes.length)
        nodes.splice(index, 0, command.node)
        return { ...page, nodes }
      })

    case 'removeNode':
      return mapPage(doc, command.pageId, (page) => {
        const target = findNode(page, command.nodeId)
        if (!target || target.locked) return page
        return { ...page, nodes: page.nodes.filter((node) => node.id !== command.nodeId) }
      })

    case 'updateNode':
      return mapPage(doc, command.pageId, (page) => {
        const patch = withoutUndefined(command.patch)
        if (Object.keys(patch).length === 0) return page
        const target = findNode(page, command.nodeId)
        if (!target || (target.locked && !isUnlockOnly(patch))) return page
        return {
          ...page,
          nodes: page.nodes.map((node) =>
            node.id === command.nodeId
              ? node.type === 'group'
                ? {
                    ...node,
                    ...sanitizePatch(node, patch),
                    children: Object.keys(patch).every((key) => key === 'locked')
                      ? node.children
                      : transformGroupChildren(node, patch),
                  }
                : ({ ...node, ...sanitizePatch(node, patch) } as SceneNode)
              : node,
          ),
        }
      })

    case 'moveNode':
      return mapPage(doc, command.pageId, (page) => {
        const from = page.nodes.findIndex((node) => node.id === command.nodeId)
        if (from < 0 || page.nodes[from]!.locked) return page
        const nodes = page.nodes.slice()
        const [node] = nodes.splice(from, 1)
        if (!node) return page
        nodes.splice(clamp(command.toIndex, 0, nodes.length), 0, node)
        return { ...page, nodes }
      })

    case 'addPage': {
      if (doc.pages.length >= 20 || doc.pages.some((page) => page.id === command.page.id)) {
        return doc
      }
      const pages = doc.pages.slice()
      pages.splice(clamp(command.index ?? pages.length, 0, pages.length), 0, command.page)
      return { ...doc, pages }
    }

    case 'removePage': {
      if (doc.pages.length <= 1) return doc
      return { ...doc, pages: doc.pages.filter((page) => page.id !== command.pageId) }
    }

    case 'movePage': {
      const from = doc.pages.findIndex((page) => page.id === command.pageId)
      if (from < 0) return doc
      const pages = doc.pages.slice()
      const [page] = pages.splice(from, 1)
      if (!page) return doc
      pages.splice(clamp(command.toIndex, 0, pages.length), 0, page)
      return { ...doc, pages }
    }

    case 'setPageSize':
      return mapPage(doc, command.pageId, (page) => {
        if (page.width === command.width && page.height === command.height) return page
        const sx = command.width / page.width
        const sy = command.height / page.height
        return {
          ...page,
          width: command.width,
          height: command.height,
          nodes: page.nodes.map((node) => scaleNode(node, sx, sy)),
        }
      })

    case 'setBackground':
      return mapPage(doc, command.pageId, (page) => {
        const { gradient: _previous, ...rest } = page
        return command.gradient
          ? { ...rest, background: command.background, gradient: command.gradient }
          : { ...rest, background: command.background }
      })
  }
}

function sameGradient(a: PageGradient | undefined, b: PageGradient | null): boolean {
  if (!a || !b) return !a && !b
  return a.from === b.from && a.to === b.to && a.angle === b.angle
}

/**
 * Calcula el comando que deshace `command`, mirando el documento ANTES de
 * aplicarlo. Devuelve null si el comando no tiene efecto (nodo inexistente).
 */
export function invertCommand(doc: DesignDocument, command: Command): Command | null {
  if (command.type === 'batch') {
    if (command.commands.length === 0) return null
    // Cada inverso se calcula contra el estado que deja el comando
    // anterior; el lote inverso se aplica en orden contrario.
    let current = doc
    const inverses: Command[] = []
    for (const inner of command.commands) {
      const inverse = invertCommand(current, inner)
      if (inverse) inverses.unshift(inverse)
      current = applyCommand(current, inner)
    }
    if (inverses.length === 0) return null
    return { type: 'batch', commands: inverses }
  }

  if (command.type === 'addPage') {
    return { type: 'removePage', pageId: command.page.id }
  }
  const page = findPage(doc, command.pageId)
  if (!page) return null

  switch (command.type) {
    case 'addNode':
      return { type: 'removeNode', pageId: command.pageId, nodeId: command.node.id }

    case 'removeNode': {
      const index = page.nodes.findIndex((node) => node.id === command.nodeId)
      const node = index >= 0 ? page.nodes[index] : undefined
      if (!node || node.locked) return null
      return { type: 'addNode', pageId: command.pageId, node, index }
    }

    case 'updateNode': {
      const node = findNode(page, command.nodeId)
      if (!node || (node.locked && !isUnlockOnly(command.patch))) return null
      const patch: Record<string, unknown> = {}
      for (const key of Object.keys(command.patch)) {
        patch[key] = (node as unknown as Record<string, unknown>)[key]
      }
      if (Object.keys(patch).length === 0) return null
      return {
        type: 'updateNode',
        pageId: command.pageId,
        nodeId: command.nodeId,
        patch: patch as NodePatch,
      }
    }

    case 'moveNode': {
      const from = page.nodes.findIndex((node) => node.id === command.nodeId)
      if (from < 0 || page.nodes[from]!.locked) return null
      if (from === command.toIndex) return null
      return { type: 'moveNode', pageId: command.pageId, nodeId: command.nodeId, toIndex: from }
    }

    case 'movePage': {
      const from = doc.pages.findIndex((candidate) => candidate.id === command.pageId)
      if (from < 0 || from === command.toIndex) return null
      return { type: 'movePage', pageId: command.pageId, toIndex: from }
    }

    case 'removePage': {
      if (doc.pages.length <= 1) return null
      const index = doc.pages.findIndex((candidate) => candidate.id === command.pageId)
      const removed = index >= 0 ? doc.pages[index] : undefined
      if (!removed) return null
      return { type: 'addPage', page: removed, index }
    }

    case 'setPageSize': {
      if (page.width === command.width && page.height === command.height) return null
      return { type: 'setPageSize', pageId: command.pageId, width: page.width, height: page.height }
    }

    case 'setBackground': {
      if (
        page.background === command.background &&
        sameGradient(page.gradient, command.gradient)
      ) {
        return null
      }
      return {
        type: 'setBackground',
        pageId: command.pageId,
        background: page.background,
        gradient: page.gradient ?? null,
      }
    }
  }
}
