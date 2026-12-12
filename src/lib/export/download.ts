import JSZip from 'jszip'
import type { DesignDocument } from '../document/schema'
import type { CanvasEngine } from '../editor/engine'
import { downloadBlob } from './video'

export type ExportFormat = 'png' | 'jpeg' | 'webp'

/** ~12 MP: suficiente para imprimir y seguro en equipos con poca memoria. */
const MAX_OUTPUT_PIXELS = 12_000_000

const EXTENSIONS: Record<ExportFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
}

const MIME: Record<ExportFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

export function safeFileName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_ ]/g, '')
    .trim()
    .replace(/\s+/g, '-')
  return base || 'diseno'
}

function triggerDownload(dataUrl: string, fileName: string): void {
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

function outputScaleFor(engine: CanvasEngine, requested: number): number {
  const page = engine.pageSize
  // Tope de píxeles para no agotar la memoria de celulares y equipos chicos.
  const cap = page.width > 0 ? Math.sqrt(MAX_OUTPUT_PIXELS / (page.width * page.height)) : 1
  return Math.max(0.25, Math.min(requested, cap))
}

/**
 * Exporta el lienzo. `outputScale` es cuántos píxeles de salida por píxel de
 * página: 2 exporta al doble de resolución.
 */
export function downloadDesign(
  engine: CanvasEngine,
  options: { format: ExportFormat; outputScale: number; fileName: string; transparent?: boolean },
): void {
  const dataUrl = engine.exportDataUrl(options.format, outputScaleFor(engine, options.outputScale), 0.92, {
    transparent: options.transparent,
  })

  // En Safari/iOS el atributo download puede ignorarse: se abre en pestaña.
  triggerDownload(dataUrl, `${safeFileName(options.fileName)}.${EXTENSIONS[options.format]}`)
}

/**
 * Muestra cada página en el lienzo una por una, en orden, y vuelve a la
 * página activa al terminar. Es lo que usan las exportaciones de todas las
 * páginas.
 */
async function forEachRenderedPage(
  engine: CanvasEngine,
  doc: DesignDocument,
  activePageIndex: number,
  outputScale: number,
  callback: (dataUrl: string, index: number) => Promise<void> | void,
): Promise<void> {
  const view = engine.getViewport()
  const display = { width: view.width, height: view.height }
  if (!display.width || !display.height || doc.pages.length === 0) {
    throw new Error('No hay páginas para exportar.')
  }

  try {
    let index = 0
    for (const page of doc.pages) {
      index += 1
      const viewDoc = { ...doc, pages: [page] }
      engine.render(viewDoc, display.width, display.height)
      await engine.waitForImages()
      engine.render(viewDoc, display.width, display.height)
      const dataUrl = engine.exportDataUrl('png', outputScaleFor(engine, outputScale))
      await callback(dataUrl, index)
    }
  } finally {
    const active = doc.pages[activePageIndex] ?? doc.pages[0]
    if (active) engine.render({ ...doc, pages: [active] }, display.width, display.height)
  }
}

/**
 * Exporta cada página como una imagen PNG separada, en orden. Sirve para
 * carruseles: el lienzo va mostrando cada página y vuelve a la activa.
 */
export async function downloadPageImages(
  engine: CanvasEngine,
  doc: DesignDocument,
  options: { fileName: string; activePageIndex: number; outputScale?: number },
): Promise<void> {
  await forEachRenderedPage(engine, doc, options.activePageIndex, options.outputScale ?? 2, (dataUrl, index) => {
    triggerDownload(dataUrl, `${safeFileName(options.fileName)}-pag${index}.png`)
  })
}

/** Exporta todas las páginas como PNG dentro de un único archivo ZIP. */
export async function downloadPageImagesZip(
  engine: CanvasEngine,
  doc: DesignDocument,
  options: { fileName: string; activePageIndex: number; outputScale?: number },
): Promise<void> {
  const zip = new JSZip()
  await forEachRenderedPage(engine, doc, options.activePageIndex, options.outputScale ?? 2, async (dataUrl, index) => {
    const blob = await (await fetch(dataUrl)).blob()
    zip.file(`pag${index}.png`, blob)
  })
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' })
  downloadBlob(blob, `${safeFileName(options.fileName)}-paginas.zip`)
}

/**
 * Guarda una copia completa del diseño como archivo. Sirve de respaldo y para
 * mover el diseño a otro dispositivo (se vuelve a importar desde Proyectos).
 */
export function downloadJson(doc: DesignDocument, fileName: string): void {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' })
  downloadBlob(blob, `${safeFileName(fileName)}.estudio.json`)
}

/**
 * Copia la página activa como imagen PNG al portapapeles del sistema.
 */
export async function copyDesignImage(engine: CanvasEngine, outputScale = 2): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('El portapapeles no está disponible')
  }
  const dataUrl = engine.exportDataUrl('png', outputScaleFor(engine, outputScale))
  const blob = await (await fetch(dataUrl)).blob()
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

export function dataUrlSize(dataUrl: string): number {
  const [, payload] = dataUrl.split(',')
  return payload ? Math.round((payload.length * 3) / 4) : 0
}

export { MIME }
