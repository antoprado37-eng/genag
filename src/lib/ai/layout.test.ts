import { describe, expect, it } from 'vitest'
import { compileDesign, type CompileContext } from './layout'

const fakeCtx: CompileContext = {
  baseUrl: '/',
  allowedAssets: [
    'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
    'packs/elementos/gastronomia/png/gastronomia_001.png',
    'packs/elementos/ejemplo.svg',
  ],
  measureImage: async () => ({ width: 2000, height: 1000 }),
  fetchText: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#111111" d="M0 0h100v100z"/></svg>',
}

const collectIds = (value: unknown, out: string[] = []): string[] => {
  if (Array.isArray(value)) {
    value.forEach((item) => collectIds(item, out))
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      if (key === 'id' && typeof entry === 'string') out.push(entry)
      else collectIds(entry, out)
    }
  }
  return out
}

describe('compilador de especificaciones (layout)', () => {
  it('compila un diseño con preset, título, imagen con marco y forma', async () => {
    const result = await compileDesign(
      {
        name: 'Flyer de prueba',
        presetId: 'ig-post',
        background: { color: '#14101f' },
        pages: [
          {
            elements: [
              { kind: 'text', text: 'GRAN EVENTO', role: 'title', rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.2 }, color: '#ffd700' },
              { kind: 'image', asset: 'packs/elementos/gastronomia/png/gastronomia_001.png', rect: { x: 0.25, y: 0.4, w: 0.5, h: 0.4 }, frame: 'circle' },
              { kind: 'shape', shape: 'star', rect: { x: 0.8, y: 0.05, w: 0.12, h: 0.12 }, fill: '#ffd700' },
            ],
          },
        ],
      },
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.doc.name).toBe('Flyer de prueba')
    expect(result.doc.pages).toHaveLength(1)
    const page = result.doc.pages[0]!
    expect(page.width).toBe(1080)
    expect(page.background).toBe('#14101f')
    expect(page.nodes.map((node) => node.type)).toEqual(['text', 'image', 'star'])
    const text = page.nodes[0]!
    if (text.type === 'text') {
      expect(text.fontSize).toBeGreaterThan(60)
      expect(text.fill).toBe('#ffd700')
      expect(text.textAlign).toBe('center')
    }
    const image = page.nodes[1]!
    if (image.type === 'image') {
      expect(image.frameShape).toBe('circle')
      expect(image.src).toContain('gastronomia_001.png')
      expect(image.crop).toBeDefined()
    }
  })

  it('compila varias páginas y fondo con imagen bloqueado', async () => {
    const result = await compileDesign(
      {
        name: 'Presentación de prueba',
        width: 1920,
        height: 1080,
        background: { asset: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg' },
        pages: [
          { elements: [{ kind: 'text', text: 'PORTADA', rect: { x: 0.1, y: 0.4, w: 0.8, h: 0.2 } }] },
          { elements: [{ kind: 'text', text: 'Contenido', rect: { x: 0.1, y: 0.2, w: 0.8, h: 0.15 } }] },
        ],
      },
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.doc.pages).toHaveLength(2)
    const first = result.doc.pages[0]!
    expect(first.width).toBe(1920)
    expect(first.nodes[0]?.type).toBe('image')
    expect(first.nodes[0]?.locked).toBe(true)
  })

  it('resuelve colores por token de paleta y animaciones por rol', async () => {
    const result = await compileDesign(
      {
        name: 'Con paleta',
        palette: { primary: '#ff3355' },
        background: { gradient: { from: '#14101f', to: '#7c5cff', angle: 135 } },
        pages: [
          {
            elements: [
              {
                kind: 'text',
                text: 'Hola',
                role: 'title',
                rect: { x: 0.1, y: 0.2, w: 0.8, h: 0.2 },
                color: '$primary',
                animation: { preset: 'pop' },
              },
            ],
          },
        ],
      },
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const text = result.doc.pages[0]!.nodes[0]!
    if (text.type === 'text') {
      expect(text.fill).toBe('#ff3355')
      expect(text.animation).toMatchObject({ preset: 'pop', delay: 0, duration: 0.6 })
    }
    expect(result.doc.pages[0]!.gradient?.from).toBe('#14101f')
  })

  it('ajusta la imagen en modo contain sin deformar', async () => {
    const result = await compileDesign(
      {
        name: 'Contain',
        width: 1000,
        height: 1000,
        pages: [
          {
            elements: [
              {
                kind: 'image',
                asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
                rect: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
                fit: 'contain',
              },
            ],
          },
        ],
      },
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const image = result.doc.pages[0]!.nodes[0]!
    if (image.type === 'image') {
      // Medida falsa 2000×1000 en caja 500×500: entra de 500×250 centrada.
      expect(image.width).toBe(500)
      expect(image.height).toBe(250)
      expect(image.y).toBe(375)
    }
  })

  it('compila SVG autorizado y tabla/gráfico', async () => {
    const result = await compileDesign(
      {
        name: 'Mixto',
        pages: [
          {
            elements: [
              { kind: 'svg', asset: 'packs/elementos/ejemplo.svg', rect: { x: 0.4, y: 0.05, w: 0.2, h: 0.2 }, color: '#ff0000' },
              { kind: 'table', rect: { x: 0.1, y: 0.35, w: 0.8, h: 0.3 }, rows: 2, cols: 2, cells: ['A', 'B', '1'] },
              { kind: 'chart', rect: { x: 0.1, y: 0.7, w: 0.8, h: 0.25 }, labels: ['Ene', 'Feb'], values: [10, 20] },
            ],
          },
        ],
      },
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const [svg, table, chart] = result.doc.pages[0]!.nodes
    expect(svg?.type).toBe('svg')
    if (svg?.type === 'svg') expect(svg.color).toBe('#ff0000')
    expect(table?.type).toBe('table')
    if (table?.type === 'table') expect(table.cells).toEqual(['A', 'B', '1', ''])
    expect(chart?.type).toBe('chart')
  })

  it('rechaza preset desconocido, color inválido y asset no autorizado', async () => {
    const badPreset = await compileDesign(
      { name: 'X', presetId: 'no-existe', pages: [{ elements: [] }] },
      fakeCtx,
    )
    expect(badPreset.ok).toBe(false)

    const badColor = await compileDesign(
      {
        name: 'X',
        pages: [
          {
            elements: [
              { kind: 'text', text: 'Hola', rect: { x: 0, y: 0, w: 0.5, h: 0.2 }, color: 'rojo' },
            ],
          },
        ],
      },
      fakeCtx,
    )
    expect(badColor.ok).toBe(false)

    const badAsset = await compileDesign(
      {
        name: 'X',
        pages: [
          {
            elements: [
              { kind: 'image', asset: 'packs/elementos/no-autorizado.png', rect: { x: 0, y: 0, w: 0.5, h: 0.5 } },
            ],
          },
        ],
      },
      fakeCtx,
    )
    expect(badAsset.ok).toBe(false)
    if (!badAsset.ok) expect(badAsset.errors.join(' ')).toContain('no autorizado')
  })

  it('los ids generados no se repiten entre compilaciones', async () => {
    const spec = {
      name: 'Ids',
      pages: [
        {
          elements: [
            { kind: 'text', text: 'Hola', rect: { x: 0.1, y: 0.1, w: 0.5, h: 0.2 } },
            { kind: 'shape', shape: 'rect', rect: { x: 0.1, y: 0.5, w: 0.3, h: 0.3 }, fill: '#7c5cff' },
          ],
        },
      ],
    }
    const first = await compileDesign(spec, fakeCtx)
    const second = await compileDesign(spec, fakeCtx)
    expect(first.ok && second.ok).toBe(true)
    if (!first.ok || !second.ok) return
    const idsA = new Set(collectIds(first.doc))
    const idsB = collectIds(second.doc)
    expect(idsB.some((id) => idsA.has(id))).toBe(false)
    expect(idsA.size).toBe(collectIds(first.doc).length)
  })
})
