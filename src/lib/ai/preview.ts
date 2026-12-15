import { CanvasEngine } from '../editor/engine'
import { cargarLetra } from '../letras'
import type { DesignDocument, SceneNode } from '../document/schema'

/**
 * GENA AI — vista previa real de una propuesta.
 *
 * Renderiza el documento en un motor Fabric temporario sobre un canvas
 * que nunca entra a la pantalla: el lienzo visible no se toca. Se
 * precargan las fuentes del diseño y se espera a que las fotos carguen
 * antes de capturar, así la imagen es fiel (no un placeholder).
 */

export function collectFontFamilies(doc: DesignDocument): string[] {
  const out = new Set<string>()
  const walk = (nodes: SceneNode[]) => {
    for (const node of nodes) {
      if (node.type === 'text') out.add(node.fontFamily)
      else if (node.type === 'group') walk(node.children)
    }
  }
  doc.pages.forEach((page) => walk(page.nodes))
  return [...out]
}

const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve())
  })

/**
 * Renderiza la primera página del documento a un PNG (data URL) de
 * ~`width` píxeles de ancho. Crea y libera su propio motor.
 */
export async function renderDesignPreview(
  doc: DesignDocument,
  width = 480,
): Promise<string> {
  const page = doc.pages[0]
  if (!page) throw new Error('El diseño no tiene páginas')

  const fonts = collectFontFamilies(doc)
  if (fonts.length > 0) {
    await Promise.allSettled(fonts.map((font) => cargarLetra(font)))
  }

  const canvas = document.createElement('canvas')
  const engine = new CanvasEngine(canvas, {
    onChange: () => {},
    onSelection: () => {},
  })
  try {
    const height = Math.max(1, Math.round((width * page.height) / page.width))
    const single = { ...doc, pages: [page] }
    engine.render(single, width, height)
    await engine.waitForImages()
    // Segunda pasada: las fotos que terminaron de cargar entran al cuadro.
    engine.render(single, width, height)
    await nextFrame()
    return engine.exportDataUrl('png', width / page.width)
  } finally {
    engine.dispose()
  }
}
