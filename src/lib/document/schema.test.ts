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
    expect(allowedPatchKeys('text')).not.toContain('radius')
    expect(allowedPatchKeys('image')).not.toContain('fill')
    expect(allowedPatchKeys('rect')).toContain('radius')
  })
})
