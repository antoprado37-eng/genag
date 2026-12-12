import {
  sanitizePatch,
  type DesignDocument,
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
  | {
      type: 'setBackground'
      pageId: string
      background: string
      /** null quita el degradado. */
      gradient: PageGradient | null
    }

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

function withoutUndefined(patch: NodePatch): NodePatch {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) result[key] = value
  }
  return result as NodePatch
}

/** Aplica un comando y devuelve un documento nuevo. Nunca muta el original. */
export function applyCommand(doc: DesignDocument, command: Command): DesignDocument {
  switch (command.type) {
    case 'addNode':
      return mapPage(doc, command.pageId, (page) => {
        if (page.nodes.some((node) => node.id === command.node.id)) return page
        const nodes = page.nodes.slice()
        const index = clamp(command.index ?? nodes.length, 0, nodes.length)
        nodes.splice(index, 0, command.node)
        return { ...page, nodes }
      })

    case 'removeNode':
      return mapPage(doc, command.pageId, (page) => ({
        ...page,
        nodes: page.nodes.filter((node) => node.id !== command.nodeId),
      }))

    case 'updateNode':
      return mapPage(doc, command.pageId, (page) => {
        const patch = withoutUndefined(command.patch)
        if (Object.keys(patch).length === 0) return page
        return {
          ...page,
          nodes: page.nodes.map((node) =>
            node.id === command.nodeId
              ? ({ ...node, ...sanitizePatch(node, patch) } as SceneNode)
              : node,
          ),
        }
      })

    case 'moveNode':
      return mapPage(doc, command.pageId, (page) => {
        const from = page.nodes.findIndex((node) => node.id === command.nodeId)
        if (from < 0) return page
        const nodes = page.nodes.slice()
        const [node] = nodes.splice(from, 1)
        if (!node) return page
        nodes.splice(clamp(command.toIndex, 0, nodes.length), 0, node)
        return { ...page, nodes }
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
  const page = findPage(doc, command.pageId)
  if (!page) return null

  switch (command.type) {
    case 'addNode':
      return { type: 'removeNode', pageId: command.pageId, nodeId: command.node.id }

    case 'removeNode': {
      const index = page.nodes.findIndex((node) => node.id === command.nodeId)
      const node = index >= 0 ? page.nodes[index] : undefined
      if (!node) return null
      return { type: 'addNode', pageId: command.pageId, node, index }
    }

    case 'updateNode': {
      const node = findNode(page, command.nodeId)
      if (!node) return null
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
      if (from < 0) return null
      if (from === command.toIndex) return null
      return { type: 'moveNode', pageId: command.pageId, nodeId: command.nodeId, toIndex: from }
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
