import { describe, expect, it } from 'vitest'
import { createDocument } from './factory'
import { allowedPatchKeys, parseDocument, safeParseDocument } from './schema'

describe('documento', () => {
  it('acepta un documento creado por la fábrica', () => {
    const doc = createDocument('Flyer', { width: 1080, height: 1350 })
    expect(parseDocument(doc)).toEqual(doc)
  })

  it('rechaza un documento sin páginas', () => {
    const doc = { ...createDocument('Flyer', { width: 1080, height: 1350 }), pages: [] }
    expect(safeParseDocument(doc).ok).toBe(false)
  })

  it('rechaza colores fuera del formato hexadecimal', () => {
    const doc = createDocument('Flyer', { width: 1080, height: 1350 })
    const broken = {
      ...doc,
      pages: [{ ...doc.pages[0]!, background: 'rojo' }],
    }
    expect(safeParseDocument(broken).ok).toBe(false)
  })

  it('rechaza valores de estilo fuera de rango', () => {
    const doc = createDocument('Flyer', { width: 1080, height: 1350 })
    const node = {
      id: 't1',
      type: 'text' as const,
      x: 0,
      y: 0,
      width: 100,
      height: 40,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      text: 'Hola',
      fontSize: 9999,
      fontFamily: 'Arial',
      fontStyle: 'normal' as const,
      fontWeight: 700 as const,
      textAlign: 'center' as const,
      lineHeight: 1.2,
      fill: '#111827',
    }
    const broken = { ...doc, pages: [{ ...doc.pages[0]!, nodes: [node] }] }
    expect(safeParseDocument(broken).ok).toBe(false)
  })

  it('limita los campos editables según el tipo de nodo', () => {
    expect(allowedPatchKeys('text')).toContain('fontSize')
    expect(allowedPatchKeys('text')).toContain('letterSpacing')
    expect(allowedPatchKeys('text')).not.toContain('radius')
    expect(allowedPatchKeys('image')).not.toContain('fill')
    expect(allowedPatchKeys('image')).toContain('radius')
    expect(allowedPatchKeys('image')).toContain('filters')
    expect(allowedPatchKeys('rect')).toContain('radius')
    expect(allowedPatchKeys('rect')).toContain('shadow')
  })

  it('acepta degradados, contorno, sombra y ajustes de imagen', () => {
    const doc = createDocument('Neón', { width: 1080, height: 1080 })
    const page = doc.pages[0]!
    page.gradient = { from: '#241046', to: '#05040a', angle: 160 }
    page.nodes = [
      {
        id: 't1', type: 'text', x: 0, y: 0, width: 100, height: 40, rotation: 0,
        opacity: 1, locked: false, visible: true, text: 'Hola', fontSize: 48,
        fontFamily: 'Arial', fontStyle: 'normal', fontWeight: 700,
        textAlign: 'center', lineHeight: 1.2, letterSpacing: 12, fill: '#111827',
        stroke: '#c6ff00', strokeWidth: 3,
        shadow: { color: '#c6ff00', blur: 20, offsetX: 0, offsetY: 0 },
      },
      {
        id: 'i1', type: 'image', x: 0, y: 0, width: 200, height: 200, rotation: 0,
        opacity: 1, locked: false, visible: true, src: 'data:image/png;base64,aaa',
        naturalWidth: 8, naturalHeight: 8, radius: 100, flipX: true,
        filters: { brightness: -0.2, grayscale: true },
        shadow: { color: '#000000', blur: 12, offsetX: 2, offsetY: 4 },
      },
    ]
    expect(safeParseDocument(doc).ok).toBe(true)
  })

  it('rechaza un espaciado de letras exagerado', () => {
    const doc = createDocument('Flyer', { width: 1080, height: 1350 })
    const text = {
      id: 't1', type: 'text', x: 0, y: 0, width: 100, height: 40, rotation: 0,
      opacity: 1, locked: false, visible: true, text: 'Hola', fontSize: 48,
      fontFamily: 'Arial', fontStyle: 'normal', fontWeight: 700,
      textAlign: 'center', lineHeight: 1.2, letterSpacing: 9999, fill: '#111827',
    }
    const broken = { ...doc, pages: [{ ...doc.pages[0]!, nodes: [text] }] }
    expect(safeParseDocument(broken).ok).toBe(false)
  })

  it('acepta animaciones y rechaza las que no existen', () => {
    const doc = createDocument('Reel', { width: 1080, height: 1920 })
    const text = {
      id: 't1', type: 'text', x: 0, y: 0, width: 100, height: 40, rotation: 0,
      opacity: 1, locked: false, visible: true, text: 'Hola', fontSize: 48,
      fontFamily: 'Arial', fontStyle: 'normal', fontWeight: 700,
      textAlign: 'center', lineHeight: 1.2, fill: '#111827',
      animation: { preset: 'rise', delay: 0.5, duration: 0.8 },
    }
    expect(safeParseDocument({ ...doc, pages: [{ ...doc.pages[0]!, nodes: [text] }] }).ok).toBe(true)

    const unknown = {
      ...text,
      animation: { preset: 'teletransportar', delay: 0, duration: 0.8 },
    }
    expect(safeParseDocument({ ...doc, pages: [{ ...doc.pages[0]!, nodes: [unknown] }] }).ok).toBe(false)

    const negative = { ...text, animation: { preset: 'rise', delay: -1, duration: 0.8 } }
    expect(safeParseDocument({ ...doc, pages: [{ ...doc.pages[0]!, nodes: [negative] }] }).ok).toBe(false)

    // Sin animación (null) también es válido: es como borrarla.
    expect(safeParseDocument({ ...doc, pages: [{ ...doc.pages[0]!, nodes: [{ ...text, animation: null }] }] }).ok).toBe(true)
  })

  it('permite animar cualquier tipo de elemento', () => {
    for (const kind of ['text', 'rect', 'ellipse', 'image'] as const) {
      expect(allowedPatchKeys(kind)).toContain('animation')
    }
  })
})
