import { createDocument, createId, createTextNode } from './document/factory'
import type { DesignDocument, SceneNode, TextNode } from './document/schema'

export type BibliotecaTextStyle = {
  fill?: string[]
  stroke?: string
  shadow?: string
  font?: string
  weight?: number
}

export type BibliotecaLayer = {
  id?: string
  type: string
  label?: string
  x?: number
  y?: number
  width?: number
  height?: number
  rotation?: number
  opacity?: number
  hidden?: boolean
  src?: string
  color?: string
  shape?: string
  text?: string
  style?: string
  fontSize?: number
  fontFamily?: string
  align?: string
  italic?: boolean
  mask?: string
  border?: string
  borderWidth?: number
  radius?: number
}

export type BibliotecaScene = {
  id: string
  title: string
  category?: string
  width: number
  height: number
  layers: BibliotecaLayer[]
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/**
 * Las escenas de la Biblioteca traen fuentes de Google (Noto, Comfortaa,
 * EB Garamond) que no empaquetamos: se mapean a fuentes locales equivalentes.
 */
function mapFont(fontFamily?: string, styleFont?: string): string {
  const value = `${fontFamily ?? ''} ${styleFont ?? ''}`
  if (/mono/i.test(value)) return '"Courier New", monospace'
  if (/serif|garamond/i.test(value) && !/sans/i.test(value)) return 'Georgia, serif'
  return 'Montserrat, system-ui, sans-serif'
}

function baseProps(layer: BibliotecaLayer) {
  return {
    x: Math.round(layer.x ?? 0),
    y: Math.round(layer.y ?? 0),
    width: Math.max(1, Math.round(layer.width ?? 100)),
    height: Math.max(1, Math.round(layer.height ?? 100)),
    rotation: layer.rotation ?? 0,
    opacity: clamp01(layer.opacity ?? 1),
    locked: false,
    visible: layer.hidden !== true,
  }
}

/**
 * Convierte una escena de la Biblioteca (capas fondo/marco/foto/texto/forma)
 * a un documento del editor, resolviendo las rutas de imagen a URLs locales.
 */
export function sceneToDocument(
  scene: BibliotecaScene,
  resolveAsset: (src: string) => string,
  textStyles: Record<string, BibliotecaTextStyle> = {},
): DesignDocument {
  const doc = createDocument(scene.title, { width: scene.width, height: scene.height })
  const page = doc.pages[0]!
  page.background = '#111827'

  const nodes: SceneNode[] = []

  for (const layer of scene.layers) {
    const base = baseProps(layer)

    if (layer.type === 'text') {
      const style = layer.style ? textStyles[layer.style] : undefined
      const fontSize = layer.fontSize ?? 48
      const text: TextNode = {
        ...createTextNode(page, layer.text ?? ''),
        ...base,
        text: layer.text ?? '',
        fontSize,
        fontFamily: mapFont(layer.fontFamily, style?.font),
        fontStyle: layer.italic ? 'italic' : 'normal',
        fontWeight: (style?.weight ?? 400) >= 700 ? 700 : 400,
        textAlign:
          layer.align === 'center' || layer.align === 'right' || layer.align === 'justify'
            ? layer.align
            : 'left',
        lineHeight: 1.15,
        fill: layer.color || style?.fill?.[0] || '#ffffff',
        stroke: style?.stroke,
        strokeWidth: style?.stroke ? Math.max(1, Math.round(fontSize * 0.04)) : 0,
        shadow: style?.shadow
          ? {
              color: style.shadow,
              blur: Math.round(fontSize * 0.18),
              offsetX: 0,
              offsetY: Math.round(fontSize * 0.05),
            }
          : null,
      }
      nodes.push(text)
      continue
    }

    if (layer.type === 'shape') {
      nodes.push({
        id: createId('r'),
        type: 'rect',
        ...base,
        fill: layer.color || '#111827',
        stroke: layer.color || '#111827',
        strokeWidth: 0,
        radius: 0,
      })
      continue
    }

    if (layer.type === 'photo' && layer.border) {
      const borderWidth = layer.borderWidth ?? 0
      const backing =
        layer.mask === 'circle'
          ? {
              id: createId('e'),
              type: 'ellipse' as const,
              fill: layer.border,
              stroke: layer.border,
              strokeWidth: 0,
              radius: 0,
            }
          : {
              id: createId('r'),
              type: 'rect' as const,
              fill: layer.border,
              stroke: layer.border,
              strokeWidth: 0,
              radius: layer.radius ?? 12,
            }
      nodes.push({
        ...backing,
        x: base.x - borderWidth,
        y: base.y - borderWidth,
        width: base.width + borderWidth * 2,
        height: base.height + borderWidth * 2,
        rotation: base.rotation,
        opacity: base.opacity,
        locked: false,
        visible: base.visible,
      })
    }

    if (layer.type === 'background' || layer.type === 'image' || layer.type === 'frame' || layer.type === 'photo') {
      if (!layer.src) continue
      nodes.push({
        id: createId('i'),
        type: 'image',
        ...base,
        src: resolveAsset(layer.src),
        naturalWidth: base.width,
        naturalHeight: base.height,
        ...(layer.type === 'photo'
          ? {
              frameShape: layer.mask === 'circle' ? ('circle' as const) : undefined,
              radius: layer.radius ?? (layer.mask === 'circle' ? undefined : 12),
            }
          : {}),
      })
      continue
    }
    // Tipos desconocidos se saltean: el resto de la escena sigue intacto.
  }

  page.nodes = nodes
  return doc
}
