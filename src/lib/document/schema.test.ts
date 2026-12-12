import { describe, expect, it } from 'vitest'
import { createDocument } from './factory'
import { allowedPatchKeys, parseDocument, safeParseDocument, stylePatchOf } from './schema'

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
    expect(allowedPatchKeys('text')).toContain('flipX')
    expect(allowedPatchKeys('rect')).toContain('flipY')
    expect(allowedPatchKeys('text')).not.toContain('radius')
    expect(allowedPatchKeys('image')).not.toContain('fill')
    expect(allowedPatchKeys('image')).toContain('radius')
    expect(allowedPatchKeys('image')).toContain('filters')
    expect(allowedPatchKeys('image')).toContain('crop')
    expect(allowedPatchKeys('image')).toContain('frameShape')
    expect(allowedPatchKeys('image')).toContain('src')
    expect(allowedPatchKeys('image')).toContain('naturalWidth')
    expect(allowedPatchKeys('rect')).toContain('radius')
    expect(allowedPatchKeys('rect')).toContain('shadow')
    expect(allowedPatchKeys('star')).toContain('fill')
    expect(allowedPatchKeys('star')).toContain('shadow')
    expect(allowedPatchKeys('triangle')).toContain('fill')
    expect(allowedPatchKeys('triangle')).toContain('shadow')
    expect(allowedPatchKeys('heart')).toContain('fill')
    expect(allowedPatchKeys('heart')).toContain('shadow')
    expect(allowedPatchKeys('diamond')).toContain('fill')
    expect(allowedPatchKeys('diamond')).toContain('shadow')
    expect(allowedPatchKeys('group')).toContain('flipX')
    expect(allowedPatchKeys('group')).not.toContain('fill')
    expect(allowedPatchKeys('svg')).toContain('color')
    expect(allowedPatchKeys('svg')).toContain('src')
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
        textAlign: 'center', lineHeight: 1.2, letterSpacing: 12, underline: true, linethrough: true, overline: true, textDecorationColor: '#ff0000', textCurve: { radius: 200 }, shadows: [{ color: '#000000', blur: 12, offsetX: 4, offsetY: 6 }], flipX: true, flipY: true, fillGradient: { stops: [{ offset: 0, color: '#111827' }, { offset: 1, color: '#c6ff00' }], angle: 135 }, fill: '#111827',
        stroke: '#c6ff00', strokeWidth: 3,
        shadow: { color: '#c6ff00', blur: 20, offsetX: 0, offsetY: 0 },
      },
      {
        id: 'i1', type: 'image', x: 0, y: 0, width: 200, height: 200, rotation: 0,
        opacity: 1, locked: false, visible: true, src: 'data:image/png;base64,aaa',
        naturalWidth: 8, naturalHeight: 8, radius: 100, flipX: true, frameShape: 'star',
        crop: { left: 0.1, top: 0.2, right: 0.1, bottom: 0.2 },
        filters: { brightness: -0.2, grayscale: true, sepia: true },
        shadow: { color: '#000000', blur: 12, offsetX: 2, offsetY: 4 },
      },
      {
        id: 's1', type: 'star', x: 0, y: 0, width: 100, height: 100, rotation: 0,
        opacity: 1, locked: false, visible: true, fill: '#f59e0b',
        stroke: '#111827', strokeWidth: 2, radius: 0,
      },
      {
        id: 'g1', type: 'group', x: 0, y: 0, width: 200, height: 100, rotation: 0,
        opacity: 1, locked: false, visible: true,
        children: [
          {
            id: 'r1', type: 'rect', x: 0, y: 0, width: 100, height: 100, rotation: 0,
            opacity: 1, locked: false, visible: true, fill: '#ffffff',
            stroke: '#111827', strokeWidth: 0, radius: 0,
          },
        ],
      },
      {
        id: 'v1', type: 'svg', x: 0, y: 0, width: 120, height: 120, rotation: 0,
        opacity: 1, locked: false, visible: true,
        src: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#ff0000"/></svg>',
        naturalWidth: 100, naturalHeight: 100, color: '#00cc66', shadow: null,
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

  it('extrae solo el estilo, sin posición ni animación', () => {
    const textPatch = stylePatchOf({
      id: 't1', type: 'text', x: 10, y: 20, width: 300, height: 80, rotation: 15,
      opacity: 0.5, locked: false, visible: true, text: 'Hola', fontSize: 64,
      fontFamily: 'Georgia, serif', fontStyle: 'italic', fontWeight: 700,
      textAlign: 'center', lineHeight: 1.1, letterSpacing: 4, fill: '#111827',
      stroke: '#c6ff00', strokeWidth: 3,
      shadow: { color: '#000000', blur: 10, offsetX: 2, offsetY: 4 },
      animation: { preset: 'pop', delay: 0.2, duration: 0.6 },
    })
    expect(textPatch).toMatchObject({ fontFamily: 'Georgia, serif', fontSize: 64, fill: '#111827' })
    expect(textPatch).not.toHaveProperty('x')
    expect(textPatch).not.toHaveProperty('width')
    expect(textPatch).not.toHaveProperty('opacity')
    expect(textPatch).not.toHaveProperty('animation')
    expect(textPatch).not.toHaveProperty('text')

    const imagePatch = stylePatchOf({
      id: 'i1', type: 'image', x: 0, y: 0, width: 400, height: 200, rotation: 0,
      opacity: 1, locked: false, visible: true,
      src: 'data:image/png;base64,aaa', naturalWidth: 8, naturalHeight: 8,
      radius: 80, flipX: true, filters: { brightness: 0.2 },
      shadow: { color: '#000000', blur: 12, offsetX: 2, offsetY: 4 },
    })
    expect(imagePatch).toMatchObject({ radius: 80, flipX: true, filters: { brightness: 0.2 } })
    expect(imagePatch).not.toHaveProperty('src')
    expect(imagePatch).not.toHaveProperty('height')
  })

  it('acepta el formato simplificado de plantillas (sin ids ni defaults)', () => {
    const doc = {
      version: 1,
      name: 'Aniversario de clan',
      pages: [{
        width: 1080,
        height: 1080,
        background: '#200305',
        nodes: [
          {
            id: 'n1', type: 'rect', x: 378, y: 58, width: 324, height: 324, rotation: 0,
            opacity: 1, locked: true, visible: true, fill: '#f2c35b', radius: 158,
          },
          {
            id: 'n2', type: 'image', x: 390, y: 70, width: 300, height: 300, rotation: 0,
            opacity: 1, locked: false, visible: true, radius: 150,
            src: 'data:image/png;base64,aaa',
          },
          {
            id: 'n3', type: 'text', x: 64, y: 500, width: 900, height: 80, rotation: 0,
            opacity: 1, locked: false, visible: true, text: '1er ANIVERSARIO',
            align: 'center', fontFamily: 'Impact, sans-serif', fontSize: 64,
            fill: '#ffffff', strokeWidth: 0,
          },
          {
            id: 'n4', type: 'star', x: 10, y: 10, width: 60, height: 60, rotation: 0,
            opacity: 1, locked: true, visible: true, fill: '#f2c35b',
          },
        ],
      }],
    }

    const parsed = safeParseDocument(doc)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error(parsed.error)

    expect(parsed.document.id).toBeTruthy()
    const page = parsed.document.pages[0]!
    expect(page.id).toBeTruthy()
    const [rect, image, text, star] = page.nodes
    expect(rect).toMatchObject({ locked: true, strokeWidth: 0 })
    expect(image).toMatchObject({ naturalWidth: 300, naturalHeight: 300, radius: 150 })
    expect(text).toMatchObject({
      textAlign: 'center',
      fontStyle: 'normal',
      fontWeight: 700,
      lineHeight: 1.2,
    })
    expect(text).not.toHaveProperty('align')
    expect(star).toMatchObject({ strokeWidth: 0, radius: 0 })
  })
})
