import type { DesignDocument } from '../document/schema'
import type { CanvasEngine } from '../editor/engine'
import { safeFileName } from './download'
import { downloadBlob } from './video'

/** ~12 MP, igual que el resto de las exportaciones: seguro en equipos chicos. */
const MAX_OUTPUT_PIXELS = 12_000_000

const encoder = new TextEncoder()

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function decodeBase64(dataUrl: string): Uint8Array {
  const payload = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl
  const binary = atob(payload.replace(/\s/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** Lee el ancho/alto reales de un JPEG desde su segmento SOF. */
export function jpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  const SOF_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

  let i = 2
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) {
      i += 1
      continue
    }
    let marker = bytes[i + 1]!
    while (marker === 0xff && i + 2 < bytes.length) {
      i += 1
      marker = bytes[i + 1]!
    }
    if (marker === 0xd9) break
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2
      continue
    }
    if (i + 3 >= bytes.length) break
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!
    if (length < 2) break
    if (SOF_MARKERS.has(marker) && i + 8 < bytes.length) {
      const height = (bytes[i + 5]! << 8) | bytes[i + 6]!
      const width = (bytes[i + 7]! << 8) | bytes[i + 8]!
      if (width > 0 && height > 0) return { width, height }
    }
    i += 2 + length
  }
  return null
}

function num(value: number): string {
  return Number(value.toFixed(2)).toString()
}

/**
 * Arma un PDF de una sola página con la imagen JPEG adentro. Es un PDF mínimo
 * pero válido: catálogo, página, imagen y flujo de dibujo, con referencias
 * cruzadas calculadas. Sin librerías y sin costo.
 */
export type PdfPageImage = {
  jpeg: Uint8Array
  imageWidth: number
  imageHeight: number
  pageWidth: number
  pageHeight: number
  bleedMm?: number
}

/**
 * Arma un PDF con una página por imagen. Es un PDF mínimo pero válido:
 * catálogo, páginas, imágenes y flujos de dibujo, con referencias cruzadas
 * calculadas. Sin librerías y sin costo.
 */
export function buildPdfPages(pages: PdfPageImage[]): Blob {
  if (pages.length === 0) throw new Error('No hay páginas para el PDF.')
  const kids = pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ')

  const objects: Uint8Array[] = [
    encoder.encode('<< /Type /Catalog /Pages 2 0 R >>'),
    encoder.encode(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`),
  ]

  pages.forEach((options, index) => {
    const pageObject = 3 + index * 3
    const imageObject = pageObject + 1
    const contentObject = pageObject + 2
    // Los documentos de impresión se crean a 300 ppp: 2480 × 3508 px = A4.
    // El sangrado amplía el papel sin escalar el arte; TrimBox conserva el corte final.
    const bleedPt = Math.max(0, Math.min(10, options.bleedMm ?? 0)) * (72 / 25.4)
    const trimW = Math.max(1, options.pageWidth * (72 / 300))
    const trimH = Math.max(1, options.pageHeight * (72 / 300))
    const pageW = trimW + bleedPt * 2
    const pageH = trimH + bleedPt * 2
    const content = `q\n0 0 ${num(pageW)} ${num(pageH)} cm\n/Im0 Do\nQ\n`

    objects.push(
      encoder.encode(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pageW)} ${num(pageH)}] ` +
          `/TrimBox [${num(bleedPt)} ${num(bleedPt)} ${num(bleedPt + trimW)} ${num(bleedPt + trimH)}] ` +
          `/Resources << /XObject << /Im0 ${imageObject} 0 R >> >> /Contents ${contentObject} 0 R >>`,
      ),
      concat([
        encoder.encode(
          `<< /Type /XObject /Subtype /Image /Width ${options.imageWidth} /Height ${options.imageHeight} ` +
            `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${options.jpeg.length} >>\nstream\n`,
        ),
        options.jpeg,
        encoder.encode('\nendstream'),
      ]),
      encoder.encode(`<< /Length ${content.length} >>\nstream\n${content}endstream`),
    )
  })

  const header = concat([
    encoder.encode('%PDF-1.4\n%'),
    Uint8Array.from([0xe2, 0xe3, 0xcf, 0xd3]),
    encoder.encode('\n'),
  ])

  const chunks: Uint8Array[] = [header]
  const offsets: number[] = []
  let position = header.length
  objects.forEach((body, index) => {
    offsets.push(position)
    const prefix = encoder.encode(`${index + 1} 0 obj\n`)
    const suffix = encoder.encode('\nendobj\n')
    chunks.push(prefix, body, suffix)
    position += prefix.length + body.length + suffix.length
  })

  const xrefStart = position
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) xref += `${String(offset).padStart(10, '0')} 00000 n \n`
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  chunks.push(encoder.encode(xref))

  return new Blob([concat(chunks)], { type: 'application/pdf' })
}

/** Arma un PDF de una sola página con la imagen JPEG adentro. */
export function buildPdf(options: PdfPageImage): Blob {
  return buildPdfPages([options])
}

/** Exporta la página que el lienzo está mostrando como imagen para el PDF. */
async async function renderedPageImage(engine: CanvasEngine, pageWidth: number, pageHeight: number, bleedMm = 0): Promise<PdfPageImage> {
  const cap = Math.sqrt(MAX_OUTPUT_PIXELS / (pageWidth * pageHeight))
  const scale = Math.max(0.25, Math.min(2, cap))

  const dataUrl = engine.exportDataUrl('jpeg', scale, 0.92)
  let jpeg = decodeBase64(dataUrl)
  const dims = jpegDimensions(jpeg) ?? {
    width: Math.round(pageWidth * scale),
    height: Math.round(pageHeight * scale),
  }
  let imageWidth = dims.width
  let imageHeight = dims.height

  // Extiende los píxeles de los bordes hacia el área de sangrado para que
  // fondos y fotos lleguen hasta el corte, en vez de dejar un marco blanco.
  const bleedPx = Math.round(Math.max(0, Math.min(10, bleedMm)) * (300 / 25.4) * scale)
  if (bleedPx > 0) {
    const image = new Image()
    image.src = dataUrl
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = dims.width + bleedPx * 2
    canvas.height = dims.height + bleedPx * 2
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo preparar el sangrado del PDF.')
    context.drawImage(image, bleedPx, bleedPx)
    context.drawImage(image, 0, 0, dims.width, 1, bleedPx, 0, dims.width, bleedPx)
    context.drawImage(image, 0, dims.height - 1, dims.width, 1, bleedPx, bleedPx + dims.height, dims.width, bleedPx)
    context.drawImage(image, 0, 0, 1, dims.height, 0, bleedPx, bleedPx, dims.height)
    context.drawImage(image, dims.width - 1, 0, 1, dims.height, bleedPx + dims.width, bleedPx, bleedPx, dims.height)
    context.drawImage(image, 0, 0, 1, 1, 0, 0, bleedPx, bleedPx)
    context.drawImage(image, dims.width - 1, 0, 1, 1, bleedPx + dims.width, 0, bleedPx, bleedPx)
    context.drawImage(image, 0, dims.height - 1, 1, 1, 0, bleedPx + dims.height, bleedPx, bleedPx)
    context.drawImage(image, dims.width - 1, dims.height - 1, 1, 1, bleedPx + dims.width, bleedPx + dims.height, bleedPx, bleedPx)
    jpeg = decodeBase64(canvas.toDataURL('image/jpeg', 0.92))
    imageWidth = canvas.width
    imageHeight = canvas.height
  }

  return { jpeg, imageWidth, imageHeight, pageWidth, pageHeight, bleedMm }
}

/** Exporta el diseño actual como PDF de una página, listo para imprimir. */
export async function downloadPdf(engine: CanvasEngine, fileName: string, bleedMm = 0): Promise<void> {
  const page = engine.pageSize
  if (!page.width || !page.height) throw new Error('No hay página para exportar el PDF.')
  const pdf = buildPdf(await renderedPageImage(engine, page.width, page.height, bleedMm))
  downloadBlob(pdf, `${safeFileName(fileName)}.pdf`)
}

/**
 * Exporta todas las páginas en un solo PDF, una por hoja. El lienzo va
 * mostrando cada página en orden y vuelve a la que estaba activa al terminar.
 */
export async function downloadPdfPages(
  engine: CanvasEngine,
  doc: DesignDocument,
  fileName: string,
  activePageIndex: number,
  bleedMm = 0,
): Promise<void> {
  const view = engine.getViewport()
  const display = { width: view.width, height: view.height }
  if (!display.width || !display.height || doc.pages.length === 0) {
    throw new Error('No hay páginas para exportar el PDF.')
  }

  const images: PdfPageImage[] = []
  try {
    for (const page of doc.pages) {
      const viewDoc = { ...doc, pages: [page] }
      engine.render(viewDoc, display.width, display.height)
      await engine.waitForImages()
      engine.render(viewDoc, display.width, display.height)
      images.push(await renderedPageImage(engine, page.width, page.height, bleedMm))
    }
  } finally {
    const active = doc.pages[activePageIndex] ?? doc.pages[0]
    if (active) engine.render({ ...doc, pages: [active] }, display.width, display.height)
  }

  downloadBlob(buildPdfPages(images), `${safeFileName(fileName)}.pdf`)
}
