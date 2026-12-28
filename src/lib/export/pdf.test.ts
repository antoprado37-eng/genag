import { describe, expect, it } from 'vitest'
import { buildPdf, buildPdfPages, jpegDimensions } from './pdf'

describe('PDF', () => {
  it('lee el tamaño real de un JPEG desde su encabezado', () => {
    // JPEG mínimo: SOI + SOF0 con alto 64 y ancho 128.
    const bytes = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x40, 0x00, 0x80, 0x01, 0x01, 0x11, 0x00,
    ])
    expect(jpegDimensions(bytes)).toEqual({ width: 128, height: 64 })
    expect(jpegDimensions(new Uint8Array([1, 2, 3]))).toBeNull()
  })

  it('arma un PDF válido con la imagen adentro', async () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])
    const blob = buildPdf({ jpeg, imageWidth: 2, imageHeight: 2, pageWidth: 1080, pageHeight: 1080 })
    expect(blob.type).toBe('application/pdf')

    const text = new TextDecoder('iso-8859-1').decode(await blob.arrayBuffer())
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text).toContain('/Subtype /Image')
    expect(text).toContain('/Filter /DCTDecode')
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true)

    // Cada referencia de la tabla cruzada apunta justo al objeto.
    const xrefAt = text.indexOf('\nxref\n')
    expect(xrefAt).toBeGreaterThan(0)
    const lines = text.slice(xrefAt + 6).split('\n')
    expect(lines[0]).toBe('0 6')
    for (let object = 1; object <= 5; object += 1) {
      const line = lines[object + 1]!
      expect(line).toHaveLength(19)
      const offset = Number(line.slice(0, 10))
      expect(text.startsWith(`${object} 0 obj`, offset)).toBe(true)
    }
  })

  it('arma un PDF de varias páginas con referencias correctas', async () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])
    const blob = buildPdfPages([
      { jpeg, imageWidth: 2, imageHeight: 2, pageWidth: 1080, pageHeight: 1080 },
      { jpeg, imageWidth: 2, imageHeight: 2, pageWidth: 1080, pageHeight: 1920 },
    ])
    const text = new TextDecoder('iso-8859-1').decode(await blob.arrayBuffer())

    expect(text).toContain('/Kids [3 0 R 6 0 R] /Count 2')
    expect(text).toContain('/MediaBox [0 0 259.2 259.2]')
    expect(text).toContain('/MediaBox [0 0 259.2 460.8]')

    const xrefAt = text.indexOf('\nxref\n')
    const lines = text.slice(xrefAt + 6).split('\n')
    expect(lines[0]).toBe('0 9')
    for (let object = 1; object <= 8; object += 1) {
      const offset = Number(lines[object + 1]!.slice(0, 10))
      expect(text.startsWith(`${object} 0 obj`, offset)).toBe(true)
    }
  })
  it('usa tamaño físico A4 a 300 ppp y agrega sangrado fuera del corte', async () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])
    const blob = buildPdf({
      jpeg, imageWidth: 2, imageHeight: 2,
      pageWidth: 2480, pageHeight: 3508, bleedMm: 3,
    })
    const text = new TextDecoder('iso-8859-1').decode(await blob.arrayBuffer())
    expect(text).toContain('/MediaBox [0 0 612.21 858.93]')
    expect(text).toContain('/TrimBox [8.5 8.5 603.7 850.42]')
  })

})
