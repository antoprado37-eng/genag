import { describe, expect, it } from 'vitest'
import { sceneToDocument, type BibliotecaScene } from './biblioteca'

describe('biblioteca', () => {
  it('convierte las capas de una escena a nodos del editor', () => {
    const scene: BibliotecaScene = {
      id: '01-prueba',
      title: 'Prueba',
      width: 1080,
      height: 1080,
      layers: [
        { type: 'background', src: 'fondos/volcan.jpg', x: 0, y: 0, width: 1080, height: 1080 },
        { type: 'shape', shape: 'rect', color: '#100819', opacity: 0.3, x: 0, y: 0, width: 1080, height: 1080 },
        {
          type: 'photo', src: 'fondos/volcan.jpg', x: 100, y: 360, width: 340, height: 340,
          mask: 'circle', border: '#ffb341', borderWidth: 8,
        },
        {
          type: 'text', text: 'HOLA', style: 'oro', fontSize: 100, fontFamily: 'Noto Serif Display',
          align: 'center', x: 120, y: 350, width: 840, height: 135,
        },
        { type: 'frame', src: 'marcos/escudo.svg', x: 399, y: 70, width: 282, height: 282 },
      ],
    }

    const doc = sceneToDocument(
      scene,
      (src) => `/assets/${src}`,
      {
        oro: {
          fill: ['#fff4b9', '#c17c20'],
          stroke: '#592b0a',
          shadow: '#1b0205',
          font: 'Noto Serif Display',
          weight: 900,
        },
      },
    )

    const page = doc.pages[0]!
    expect(doc.name).toBe('Prueba')
    expect([page.width, page.height]).toEqual([1080, 1080])
    expect(page.nodes.map((node) => node.type)).toEqual(['image', 'rect', 'ellipse', 'image', 'text', 'image'])

    const photo = page.nodes[3]!
    expect(photo.type).toBe('image')
    if (photo.type !== 'image') throw new Error('Se esperaba una foto')
    expect(photo.src).toBe('/assets/fondos/volcan.jpg')
    expect(photo.frameShape).toBe('circle')

    const text = page.nodes[4]!
    expect(text.type).toBe('text')
    if (text.type !== 'text') throw new Error('Se esperaba un texto')
    expect(text.fill).toBe('#fff4b9')
    expect(text.stroke).toBe('#592b0a')
    expect(text.fontFamily).toContain('Georgia')
    expect(text.textAlign).toBe('center')
    expect(text.fontWeight).toBe(700)
  })
})
