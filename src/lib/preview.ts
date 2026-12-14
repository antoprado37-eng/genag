import type { DesignDocument, GroupNode, Page, SceneNode } from './document/schema'

export type PreviewNode = {
  type: 'text' | 'rect' | 'ellipse' | 'star' | 'triangle' | 'heart' | 'diamond' | 'image'
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  fill?: string
  radius?: number
  frameShape?: string
  text?: string
  fontSize?: number
}

export type Preview = {
  background: string
  gradient?: { from: string; to: string; angle: number }
  width: number
  height: number
  nodes: PreviewNode[]
}

/** Versión liviana del documento para dibujar miniaturas sin cargar imágenes. */
export function previewOf(doc: DesignDocument): Preview {
  const page = doc.pages[0]
  if (!page) return { background: '#ffffff', width: 1080, height: 1080, nodes: [] }
  return previewOfPage(page)
}

/** Versión liviana de una sola página, para las miniaturas de páginas. */
export function previewOfPage(page: Page): Preview {
  const flat: Array<Exclude<SceneNode, GroupNode>> = []
  const visit = (nodes: SceneNode[]) => {
    for (const node of nodes) {
      if (node.type === 'group') visit(node.children)
      else flat.push(node)
    }
  }
  visit(page.nodes as unknown as SceneNode[])
  return {
    background: page.background,
    gradient: page.gradient,
    width: page.width,
    height: page.height,
    nodes: flat.slice(0, 40).map((node) => ({
      type: node.type === 'svg' ? 'image' : node.type === 'path' || node.type === 'table' || node.type === 'chart' ? 'rect' : node.type,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      rotation: node.rotation,
      opacity: node.opacity,
      fill:
        node.type === 'chart'
          ? node.barColor ?? '#7c5cff'
          : node.type === 'table'
            ? node.headerFill ?? '#241d2e'
            : node.type === 'path'
            ? node.stroke
            : node.type === 'image' || node.type === 'svg'
            ? undefined
            : 'fillGradient' in node && node.fillGradient
              ? node.fillGradient.stops[0]!.color
              : node.fill,
      radius: node.type === 'rect' ? node.radius : undefined,
      frameShape: node.type === 'image' ? node.frameShape : undefined,
      text: node.type === 'text' ? node.text : undefined,
      fontSize: node.type === 'text' ? node.fontSize : undefined,
    })),
  }
}
