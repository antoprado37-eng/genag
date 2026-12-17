import { describe, expect, it } from 'vitest'
import { compileDesign, type CompileContext } from './layout'

const fakeCtx: CompileContext = {
  baseUrl: '/',
  allowedAssets: [
    'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
    'packs/elementos/gastronomia/png/gastronomia_001.png',
    'packs/elementos/ejemplo.svg',
    'packs/marcos/collage-marcos/botanico/f061/mascara.svg',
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

describe('Etapa 1 — capacidades visuales expuestas', () => {
  const page1 = (elements: unknown[], extra: Record<string, unknown> = {}) => ({
    name: 'Etapa 1',
    presetId: 'ig-post',
    palette: { primario: '#ff3355', sombra: '#00000066' },
    ...extra,
    pages: [{ elements }],
  })

  it('aplica rotación, sombra (fracciones→px), blendMode y flip comunes', async () => {
    const result = await compileDesign(
      page1([
        {
          kind: 'text', text: 'TÍTULO', role: 'title',
          rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.15 }, rotation: -12,
          shadow: { color: '$sombra', blur: 0.03, offsetY: 0.015 },
        },
        {
          kind: 'shape', shape: 'rect', rect: { x: 0.1, y: 0.4, w: 0.3, h: 0.1 },
          fill: '#123456', rotation: 20, blendMode: 'overlay',
          shadow: { color: '#00000066', blur: 0.02, offsetX: 0.01, offsetY: 0.02 },
        },
        {
          kind: 'image', asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
          rect: { x: 0.4, y: 0.55, w: 0.4, h: 0.3 }, fit: 'contain', flipX: true,
        },
        {
          kind: 'svg', asset: 'packs/elementos/ejemplo.svg',
          rect: { x: 0.05, y: 0.75, w: 0.15, h: 0.15 }, rotation: 8,
          shadow: { color: '#00000066', blur: 0.01 },
        },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const [text, rect, image, svg] = result.doc.pages[0]!.nodes
    expect(text).toMatchObject({
      rotation: -12,
      shadow: { color: '#00000066', blur: 32, offsetX: 0, offsetY: 16 },
    })
    expect(rect).toMatchObject({
      rotation: 20,
      blendMode: 'overlay',
      shadow: { color: '#00000066', blur: 22, offsetX: 11, offsetY: 22 },
    })
    expect(image).toMatchObject({ flipX: true })
    expect(svg).toMatchObject({
      rotation: 8,
      shadow: { color: '#00000066', blur: 11, offsetX: 0, offsetY: 0 },
    })
  })

  it('resuelve degradados de relleno en texto y formas con tokens', async () => {
    const result = await compileDesign(
      page1([
        {
          kind: 'text', text: 'NEÓN', role: 'title', rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.15 },
          gradient: { from: '$primario', to: '#ffffff', angle: 90 },
        },
        {
          kind: 'shape', shape: 'ellipse', rect: { x: 0.2, y: 0.4, w: 0.4, h: 0.2 },
          fill: '#123456', gradient: { from: '#000000', to: '$primario', angle: 135 },
        },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const [text, ellipse] = result.doc.pages[0]!.nodes
    if (text?.type === 'text') {
      expect(text.fillGradient).toEqual({
        stops: [
          { offset: 0, color: '#ff3355' },
          { offset: 1, color: '#ffffff' },
        ],
        angle: 90,
      })
    }
    if (ellipse?.type === 'ellipse') {
      expect(ellipse.fillGradient?.angle).toBe(135)
      expect(ellipse.fillGradient?.stops[1]?.color).toBe('#ff3355')
    }
  })

  it('tipografía: Bebas/elegante/script, scale, tracking, interlineado, resaltado, curva y vertical', async () => {
    const result = await compileDesign(
      page1([
        {
          kind: 'text', text: 'GRAN EVENTO', role: 'title', font: 'condensed', scale: 2,
          tracking: 0.1, lineHeight: 1.05, underline: true, highlight: '$primario',
          rect: { x: 0.05, y: 0.08, w: 0.9, h: 0.18 },
        },
        {
          kind: 'text', text: 'Editorial', role: 'subtitle', font: 'elegant',
          rect: { x: 0.1, y: 0.35, w: 0.8, h: 0.08 },
        },
        {
          kind: 'text', text: 'manuscrito', role: 'body', font: 'script', weight: 400,
          rect: { x: 0.1, y: 0.5, w: 0.8, h: 0.08 },
        },
        {
          kind: 'text', text: 'curvo', role: 'caption', curve: 0.4,
          rect: { x: 0.3, y: 0.65, w: 0.4, h: 0.1 },
        },
        {
          kind: 'text', text: 'vertical', role: 'caption', vertical: true,
          rect: { x: 0.05, y: 0.6, w: 0.08, h: 0.3 },
        },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const [big, elegant, script, curved, vertical] = result.doc.pages[0]!.nodes
    if (big?.type === 'text') {
      expect(big.fontFamily).toContain('Bebas Neue')
      expect(big.fontSize).toBe(184)
      expect(big.letterSpacing).toBe(18)
      expect(big.lineHeight).toBe(1.05)
      expect(big.underline).toBe(true)
      expect(big.textBackground).toBe('#ff3355')
    }
    if (elegant?.type === 'text') expect(elegant.fontFamily).toContain('Playfair')
    if (script?.type === 'text') expect(script.fontFamily).toContain('Caveat')
    if (curved?.type === 'text') expect(curved.textCurve).toEqual({ radius: 432 })
    if (vertical?.type === 'text') expect(vertical.textVertical).toBe(true)
  })

  it('sin campos nuevos conserva los valores por defecto de siempre', async () => {
    const result = await compileDesign(
      page1([
        { kind: 'text', text: 'Hola', role: 'title', rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.15 } },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const text = result.doc.pages[0]!.nodes[0]!
    if (text.type === 'text') {
      expect(text.fontSize).toBe(92)
      expect(text.rotation).toBe(0)
      expect(text.shadow ?? undefined).toBeUndefined()
      expect(text.letterSpacing).toBeUndefined()
      expect(text.fillGradient).toBeUndefined()
    }
  })

  it('curva y vertical juntos se rechazan', async () => {
    const result = await compileDesign(
      page1([
        {
          kind: 'text', text: 'No', curve: 0.4, vertical: true,
          rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.15 },
        },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(false)
  })

  it('imagen: punto focal en el cover y filtros aplicados', async () => {
    const base = {
      name: 'Foco', width: 1000, height: 1000,
      pages: [{
        elements: [{
          kind: 'image', asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
          rect: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, fit: 'cover',
          filters: { brightness: -0.25, contrast: 0.15, saturation: 0.2, blur: 0.1, sharpness: 0.3 },
        }],
      }],
    }
    const left = await compileDesign(
      { ...base, pages: [{ elements: [{ ...base.pages[0]!.elements[0], focus: { x: 0, y: 0.5 } }] }] },
      fakeCtx,
    )
    expect(left.ok).toBe(true)
    if (left.ok) {
      const node = left.doc.pages[0]!.nodes[0]!
      if (node.type === 'image') {
        // Foto 2000x1000 en caja cuadrada: foco a la izquierda → right=0.5.
        expect(node.crop).toEqual({ left: 0, top: 0, right: 0.5, bottom: 0 })
        expect(node.filters).toMatchObject({ brightness: -0.25, blur: 0.1, sharpness: 0.3 })
      }
    }
    const right = await compileDesign(
      { ...base, pages: [{ elements: [{ ...base.pages[0]!.elements[0], focus: { x: 1, y: 0.5 } }] }] },
      fakeCtx,
    )
    expect(right.ok).toBe(true)
    if (right.ok) {
      const node = right.doc.pages[0]!.nodes[0]!
      if (node.type === 'image') {
        expect(node.crop).toEqual({ left: 0.5, top: 0, right: 0, bottom: 0 })
      }
    }
  })

  it('fondo foto: medidas reales, cover sin estirar, foco y filtros', async () => {
    const result = await compileDesign(
      {
        name: 'Fondo', width: 1000, height: 1000,
        background: {
          asset: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
          focus: { x: 0.25, y: 0.5 },
          filters: { brightness: -0.3, contrast: 0.1 },
        },
        pages: [{ elements: [] }],
      },
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const bg = result.doc.pages[0]!.nodes[0]!
    if (bg.type === 'image') {
      expect(bg.naturalWidth).toBe(2000)
      expect(bg.naturalHeight).toBe(1000)
      expect(bg.width).toBe(1000)
      expect(bg.crop).toEqual({ left: 0, top: 0, right: 0.5, bottom: 0 })
      expect(bg.filters).toMatchObject({ brightness: -0.3 })
      expect(bg.locked).toBe(true)
    }
  })

  it('foto dentro de las letras: asset autorizado sí, inventado no', async () => {
    const ok = await compileDesign(
      page1([
        {
          kind: 'text', text: 'EVENTO', role: 'title', scale: 1.8,
          fillImage: 'packs/elementos/gastronomia/png/gastronomia_001.png',
          rect: { x: 0.05, y: 0.1, w: 0.9, h: 0.2 },
        },
      ]),
      fakeCtx,
    )
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      const text = ok.doc.pages[0]!.nodes[0]!
      if (text.type === 'text') {
        expect(text.fillImageSrc).toContain('gastronomia_001.png')
      }
    }
    const bad = await compileDesign(
      page1([
        {
          kind: 'text', text: 'EVENTO', role: 'title',
          fillImage: 'packs/elementos/inventado.png',
          rect: { x: 0.05, y: 0.1, w: 0.9, h: 0.2 },
        },
      ]),
      fakeCtx,
    )
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.errors.join(' ')).toContain('no autorizado')
  })

  it('token de paleta inexistente en un degradado avisa y no rompe', async () => {
    const result = await compileDesign(
      page1([
        {
          kind: 'text', text: 'Hola', role: 'title',
          gradient: { from: '$fantasma', to: '#ffffff', angle: 90 },
          rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.15 },
        },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.warnings.some((w) => w.includes('$fantasma'))).toBe(true)
    const text = result.doc.pages[0]!.nodes[0]!
    if (text.type === 'text') expect(text.fillGradient?.stops[0]?.color).toBe('#111827')
  })

  it('rechaza rangos fuera de lo seguro', async () => {    const badRotation = await compileDesign(
      page1([{ kind: 'text', text: 'X', rotation: 200, rect: { x: 0, y: 0, w: 0.5, h: 0.1 } }]),
      fakeCtx,
    )
    expect(badRotation.ok).toBe(false)
    const badScale = await compileDesign(
      page1([{ kind: 'text', text: 'X', scale: 3, rect: { x: 0, y: 0, w: 0.5, h: 0.1 } }]),
      fakeCtx,
    )
    expect(badScale.ok).toBe(false)
    const badTracking = await compileDesign(
      page1([{ kind: 'text', text: 'X', tracking: 0.9, rect: { x: 0, y: 0, w: 0.5, h: 0.1 } }]),
      fakeCtx,
    )
    expect(badTracking.ok).toBe(false)
    const badBlend = await compileDesign(
      page1([{ kind: 'text', text: 'X', blendMode: 'rainbow', rect: { x: 0, y: 0, w: 0.5, h: 0.1 } }]),
      fakeCtx,
    )
    expect(badBlend.ok).toBe(false)
  })
})

describe('Etapa 4 — grupos y máscaras', () => {
  const page1 = (elements: unknown[], extra: Record<string, unknown> = {}) => ({
    name: 'Etapa 4',
    presetId: 'ig-post',
    palette: { acento: '#ffd23f', fondo: '#14101f' },
    ...extra,
    pages: [{ elements }],
  })

  it('compila un grupo semántico con caja = unión de los hijos', async () => {
    const result = await compileDesign(
      page1([
        {
          kind: 'group',
          children: [
            { kind: 'shape', shape: 'rect', fill: '$acento', radius: 40, rotation: -3, rect: { x: 0.3, y: 0.8, w: 0.4, h: 0.07 } },
            { kind: 'text', text: 'SÁBADO 20 HS', role: 'body', font: 'condensed', weight: 700, color: '$fondo', rotation: -3, rect: { x: 0.3, y: 0.815, w: 0.4, h: 0.045 } },
          ],
        },
        {
          kind: 'text', text: 'fuera', role: 'caption', rect: { x: 0.4, y: 0.05, w: 0.2, h: 0.05 },
        },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const [group, solo] = result.doc.pages[0]!.nodes
    expect(solo?.type).toBe('text')
    if (group?.type === 'group') {
      expect(group.rotation).toBe(0)
      expect(group.x).toBe(324)
      expect(group.y).toBe(864)
      expect(group.width).toBe(432)
      expect(group.height).toBe(76)
      expect(group.children.map((c) => c.type)).toEqual(['rect', 'text'])
      const ids = [group.id, ...group.children.map((c) => c.id)]
      expect(new Set(ids).size).toBe(ids.length)
      expect(group.children[1]).toMatchObject({ rotation: -3 })
    }
  })

  it('rechaza grupos anidados y más de 6 grupos por página', async () => {
    const nested = await compileDesign(
      page1([
        {
          kind: 'group',
          children: [
            {
              kind: 'group',
              children: [
                { kind: 'shape', shape: 'rect', fill: '#ffffff', rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.1 } },
                { kind: 'shape', shape: 'rect', fill: '#ffffff', rect: { x: 0.1, y: 0.3, w: 0.2, h: 0.1 } },
              ],
            },
            { kind: 'shape', shape: 'rect', fill: '#ffffff', rect: { x: 0.5, y: 0.1, w: 0.2, h: 0.1 } },
          ],
        },
      ]),
      fakeCtx,
    )
    expect(nested.ok).toBe(false)

    const pill = {
      kind: 'group',
      children: [
        { kind: 'shape', shape: 'rect', fill: '#ffffff', rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.08 } },
        { kind: 'text', text: 'X', rect: { x: 0.1, y: 0.11, w: 0.2, h: 0.05 } },
      ],
    }
    const many = await compileDesign(page1(Array(7).fill(pill)), fakeCtx)
    expect(many.ok).toBe(false)
  })

  it('extrae el trazado de la máscara a clipPathData', async () => {
    const result = await compileDesign(
      page1([
        {
          kind: 'image', asset: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
          rect: { x: 0.15, y: 0.2, w: 0.45, h: 0.5 }, fit: 'cover',
          mask: 'packs/marcos/collage-marcos/botanico/f061/mascara.svg',
        },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const node = result.doc.pages[0]!.nodes[0]!
    if (node.type === 'image') {
      expect(node.clipPathData).toBe('M0 0h100v100z')
      expect(node.frameShape).toBeUndefined()
    }
  })

  it('rechaza mask+frame, mask en PNG y máscara no autorizada', async () => {
    const withFrame = await compileDesign(
      page1([
        {
          kind: 'image', asset: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
          frame: 'circle', mask: 'packs/marcos/collage-marcos/botanico/f061/mascara.svg',
          rect: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 },
        },
      ]),
      fakeCtx,
    )
    expect(withFrame.ok).toBe(false)

    const onPng = await compileDesign(
      page1([
        {
          kind: 'image', asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
          mask: 'packs/marcos/collage-marcos/botanico/f061/mascara.svg',
          rect: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 },
        },
      ]),
      fakeCtx,
    )
    expect(onPng.ok).toBe(false)

    const unauthorized = await compileDesign(
      page1([
        {
          kind: 'image', asset: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
          mask: 'packs/marcos/no-autorizada.svg',
          rect: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 },
        },
      ]),
      fakeCtx,
    )
    expect(unauthorized.ok).toBe(false)
    if (!unauthorized.ok) expect(unauthorized.errors.join(' ')).toContain('no autorizado')
  })

  it('una máscara sin trazado utilizable falla con error claro', async () => {
    const ctx = {
      ...fakeCtx,
      fetchText: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>',
    }
    const result = await compileDesign(
      page1([
        {
          kind: 'image', asset: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
          mask: 'packs/marcos/collage-marcos/botanico/f061/mascara.svg',
          rect: { x: 0.1, y: 0.1, w: 0.4, h: 0.4 },
        },
      ]),
      ctx,
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.join(' ')).toContain('trazado')
  })
})

describe('Etapas 5-6 — texto medido y caja del sujeto', () => {
  const page1 = (elements: unknown[], extra: Record<string, unknown> = {}) => ({
    name: 'Etapas 5-6',
    presetId: 'ig-post',
    ...extra,
    pages: [{ elements }],
  })

  it('encoge un título que no entra en su caja (measureText inyectado)', async () => {
    const ctx = {
      ...fakeCtx,
      measureText: (text: string, fontCss: string, trackingPx: number) => {
        const size = Number(fontCss.match(/(\d+)px/)?.[1] ?? 0)
        return text.length * size * 0.62 + trackingPx * text.length
      },
    }
    const result = await compileDesign(
      page1([
        {
          kind: 'text', text: 'GRAN TORNEO GRANDE', role: 'title',
          rect: { x: 0.1, y: 0.1, w: 0.5, h: 0.08 },
        },
      ]),
      ctx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const text = result.doc.pages[0]!.nodes[0]!
    if (text.type === 'text') {
      expect(text.fontSize).toBeLessThan(92)
      expect(text.fontSize).toBeGreaterThan(40)
    }
    expect(result.warnings.join(' ')).toContain('Texto ajustado')
  })

  it('sin medición disponible el título conserva su tamaño de rol', async () => {
    const result = await compileDesign(
      page1([
        { kind: 'text', text: 'GRAN TORNEO GRANDE', role: 'title', rect: { x: 0.1, y: 0.1, w: 0.5, h: 0.08 } },
      ]),
      fakeCtx,
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const text = result.doc.pages[0]!.nodes[0]!
    if (text.type === 'text') expect(text.fontSize).toBe(92)
  })

  it('recorta la imagen a la caja del sujeto antes de contain y de cover', async () => {
    const ctx = {
      ...fakeCtx,
      assetBoxes: {
        'packs/elementos/gastronomia/png/gastronomia_001.png': [0.25, 0.25, 0.75, 0.75] as const,
      },
    }
    const contained = await compileDesign(
      {
        name: 'Sujeto contain', width: 1000, height: 1000,
        pages: [{
          elements: [{
            kind: 'image', asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
            rect: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, fit: 'contain',
          }],
        }],
      },
      ctx,
    )
    expect(contained.ok).toBe(true)
    if (contained.ok) {
      const node = contained.doc.pages[0]!.nodes[0]!
      if (node.type === 'image') {
        // Sujeto 50%x50% (con pad 2%): el crop es la caja, no toda la foto.
        expect(node.crop?.left).toBeCloseTo(0.23)
        expect(node.crop?.top).toBeCloseTo(0.23)
        expect(node.crop?.right).toBeCloseTo(0.23)
        expect(node.width).toBe(500)
        expect(node.height).toBe(250)
      }
    }

    const covered = await compileDesign(
      {
        name: 'Sujeto cover', width: 1000, height: 1000,
        pages: [{
          elements: [{
            kind: 'image', asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
            rect: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, fit: 'cover',
          }],
        }],
      },
      ctx,
    )
    expect(covered.ok).toBe(true)
    if (covered.ok) {
      const node = covered.doc.pages[0]!.nodes[0]!
      if (node.type === 'image') {
        // Cover sobre el sujeto (1000x500) en caja cuadrada: ventana 50% centrada.
        expect(node.crop?.left).toBeCloseTo(0.365, 2)
        expect(node.crop?.right).toBeCloseTo(0.365, 2)
        expect(node.crop?.top).toBeCloseTo(0.23)
      }
    }
  })
})
