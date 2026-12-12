import type { DesignDocument } from './document/schema'

export type PreviewNode = {
  type: 'text' | 'rect' | 'ellipse' | 'image'
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  fill?: string
  radius?: number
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
  return {
    background: page?.background ?? '#ffffff',
    gradient: page?.gradient,
    width: page?.width ?? 1080,
    height: page?.height ?? 1080,
    nodes: (page?.nodes ?? []).slice(0, 40).map((node) => ({
      type: node.type,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      rotation: node.rotation,
      opacity: node.opacity,
      fill: node.type === 'image' ? undefined : node.fill,
      radius: node.type === 'rect' ? node.radius : undefined,
      text: node.type === 'text' ? node.text : undefined,
      fontSize: node.type === 'text' ? node.fontSize : undefined,
    })),
  }
}
