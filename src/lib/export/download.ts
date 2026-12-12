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

/**
 * Exporta el lienzo. `outputScale` es cuántos píxeles de salida por píxel de
 * página: 2 exporta al doble de resolución.
 */
export function downloadDesign(
  engine: CanvasEngine,
  options: { format: ExportFormat; outputScale: number; fileName: string; transparent?: boolean },
): void {
  const page = engine.pageSize
  // Tope de píxeles para no agotar la memoria de celulares y equipos chicos.
  const cap = page.width > 0 ? Math.sqrt(MAX_OUTPUT_PIXELS / (page.width * page.height)) : 1
  const scale = Math.max(0.25, Math.min(options.outputScale, cap))

  const dataUrl = engine.exportDataUrl(options.format, scale, 0.92, {
    transparent: options.transparent,
  })

  // En Safari/iOS el atributo download puede ignorarse: se abre en pestaña.
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = `${safeFileName(options.fileName)}.${EXTENSIONS[options.format]}`
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

/**
 * Guarda una copia completa del diseño como archivo. Sirve de respaldo y para
 * mover el diseño a otro dispositivo (se vuelve a importar desde Proyectos).
 */
export function downloadJson(doc: DesignDocument, fileName: string): void {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' })
  downloadBlob(blob, `${safeFileName(fileName)}.estudio.json`)
}

export function dataUrlSize(dataUrl: string): number {
  const [, payload] = dataUrl.split(',')
  return payload ? Math.round((payload.length * 3) / 4) : 0
}

export { MIME }
