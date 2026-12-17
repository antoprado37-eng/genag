import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PackItem } from '../packs'
import {
  CURATED_FONDOS,
  buildPlannerContext,
  classifyAsset,
  desiredOrientationFor,
  desiredToneFor,
  luminanceOf,
  orientationOf,
  subjectOrientationOf,
  toPlannerAsset,
  tokenizeQuery,
} from './context'
import { buildPlannerMessages } from './prompt'
import type { PlannerContextData } from './context'

function item(url: string, folder: string, pack: string, extra?: Partial<PackItem>): PackItem {
  const name = url.split('/').pop()?.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' ') ?? url
  return { url, name, folder, pack, search: `${folder} ${pack} ${url} ${name}`, ...extra }
}

const pad = (n: number) => String(n).padStart(3, '0')

/** Ítems con la misma estructura y orden del manifiesto real. */
function fakeItems(): PackItem[] {
  const elementos: PackItem[] = []
  for (let i = 1; i <= 12; i++) {
    elementos.push(item(`packs/elementos/animales/png/animales_${pad(i)}.png`, 'Elementos', 'animales'))
  }
  for (let i = 1; i <= 5; i++) {
    elementos.push(item(`packs/elementos/gamer-elementos/01_mandos_y_joysticks/${pad(i)}_mando.png`, 'Elementos', 'gamer-elementos'))
    elementos.push(item(`packs/elementos/gamer-elementos/02_consolas_y_setups/${pad(i)}_consola.png`, 'Elementos', 'gamer-elementos'))
    elementos.push(item(`packs/elementos/gastronomia/png/gastronomia_${pad(i)}.png`, 'Elementos', 'gastronomia'))
    elementos.push(item(`packs/elementos/familia-eventos/png/familia_${pad(i)}.png`, 'Elementos', 'familia-eventos'))
  }
  for (let i = 1; i <= 3; i++) {
    elementos.push(item(`packs/elementos/flores-naturaleza/png/flores_${pad(i)}.png`, 'Elementos', 'flores-naturaleza'))
  }
  for (let i = 1; i <= 4; i++) {
    elementos.push(item(`packs/elementos/pinceladas-texturas/png/pincelada_${pad(i)}.png`, 'Elementos', 'pinceladas-texturas'))
  }
  for (let i = 1; i <= 3; i++) {
    elementos.push(item(`packs/elementos/efectos-especiales/png/efecto_${pad(i)}.png`, 'Elementos', 'efectos-especiales'))
  }

  const fondos: PackItem[] = []
  // Fondos curados presentes en el índice (los de templates.ts).
  fondos.push(item(CURATED_FONDOS[0]!.url, 'Fondos', 'gamer-fondos'))
  fondos.push(item(CURATED_FONDOS[1]!.url, 'Fondos', 'gamer-fondos'))
  fondos.push(item(CURATED_FONDOS[8]!.url, 'Fondos', 'coquette-estampados'))
  for (let i = 2; i <= 6; i++) {
    fondos.push(item(`packs/fondos/gamer-fondos/04_Cyberpunk/${pad(30 + i)}_Cyberpunk_${pad(i)}.jpg`, 'Fondos', 'gamer-fondos'))
  }
  for (let i = 1; i <= 3; i++) {
    fondos.push(item(`packs/fondos/coquette-estampados/01_coquette/${pad(i)}_coquette.jpg`, 'Fondos', 'coquette-estampados'))
    fondos.push(item(`packs/fondos/fondos-delicados/10_florales/${pad(i)}_florales.jpg`, 'Fondos', 'fondos-delicados'))
  }

  const marcos: PackItem[] = []
  for (let i = 1; i <= 5; i++) {
    marcos.push(item(`packs/marcos/collage-marcos/botanico/f00${i}/borde.svg`, 'Marcos', 'collage-marcos'))
  }
  // Etapa 4: máscaras con su borde hermano en la misma carpeta.
  marcos.push(item('packs/marcos/collage-marcos/botanico/f061/mascara.svg', 'Marcos', 'collage-marcos', { width: 600, height: 600 }))
  marcos.push(item('packs/marcos/collage-marcos/botanico/f061/borde.svg', 'Marcos', 'collage-marcos', { width: 600, height: 600 }))
  marcos.push(item('packs/marcos/collage-marcos/gamer/f041/mascara.svg', 'Marcos', 'gamer-marcos', { width: 600, height: 600 }))
  marcos.push(item('packs/marcos/collage-marcos/gamer/f041/borde.svg', 'Marcos', 'gamer-marcos', { width: 600, height: 600 }))
  // Máscaras de sets de collage (foto_1_mascara.svg).
  marcos.push(item('packs/marcos/marcos-para-fotos/10_collages/100_collage_10/foto_1_mascara.svg', 'Marcos', 'marcos-para-fotos'))
  marcos.push(item('packs/marcos/marcos-para-fotos/10_collages/100_collage_10/foto_2_mascara.svg', 'Marcos', 'marcos-para-fotos'))

  // Orden tipo manifiesto: Elementos primero, Fondos y Marcos al final.
  return [...elementos, ...fondos, ...marcos]
}

const kindsOf = (urls: Array<{ kind?: string }>) => {
  const counts: Record<string, number> = {}
  for (const asset of urls) counts[asset.kind ?? 'elemento'] = (counts[asset.kind ?? 'elemento'] ?? 0) + 1
  return counts
}

describe('contexto Fase A — búsqueda por palabras', () => {
  it('separa la frase en palabras y suma sinónimos de packs', () => {
    const terms = tokenizeQuery('un flyer gamer para un torneo de futbol')
    expect(terms).toContain('gamer')
    expect(terms).toContain('futbol')
    expect(terms).toContain('esports')
    expect(terms).not.toContain('para')
    expect(terms).not.toContain('un')

    const food = tokenizeQuery('quiero una tarjeta de cumpleaños con comida')
    expect(food).toContain('gastronomia')
    expect(food).toContain('cumpleanos')
  })

  it('un pedido natural encuentra fondos gamer, no el bloque de animales', async () => {
    const ctx = await buildPlannerContext({
      query: 'un flyer gamer para un torneo de futbol',
      loadItems: async () => fakeItems(),
    })
    const urls = ctx.assets.map((asset) => asset.url)
    expect(urls.some((url) => url.includes('gamer-fondos'))).toBe(true)
    expect(urls.some((url) => url.includes('gamer-elementos'))).toBe(true)
    // Nada del bloque consecutivo animales_001..030 del índice.
    const animales = urls.filter((url) => url.includes('/animales/'))
    expect(animales.length).toBeLessThanOrEqual(2)
    // Las máscaras llegan como kind propio acotado (Etapa 4), nunca como decoración.
    const mascaraAssets = ctx.assets.filter((asset) => asset.kind === 'mascara')
    expect(mascaraAssets.length).toBeLessThanOrEqual(4)
    expect(ctx.assets.filter((asset) => asset.url.includes('mascara') && asset.kind !== 'mascara')).toHaveLength(0)
  })

  it('la selección incluye todos los tipos: fondo, elemento, marco y textura', async () => {
    const ctx = await buildPlannerContext({
      query: 'un flyer gamer para un torneo de futbol',
      loadItems: async () => fakeItems(),
    })
    const counts = kindsOf(ctx.assets)
    expect(counts.fondo ?? 0).toBeGreaterThanOrEqual(2)
    expect(counts.elemento ?? 0).toBeGreaterThanOrEqual(2)
    expect(counts.marco ?? 0).toBeGreaterThanOrEqual(2)
    expect(counts.textura ?? 0).toBeGreaterThanOrEqual(1)
    expect(ctx.assets.length).toBeLessThanOrEqual(48)
  })

  it('para una boda encuentra fondos/marcos florales o botánicos', async () => {
    const ctx = await buildPlannerContext({
      query: 'invitación de boda con flores',
      loadItems: async () => fakeItems(),
    })
    const urls = ctx.assets.map((asset) => asset.url)
    expect(urls.some((url) => url.includes('florales') || url.includes('botanico'))).toBe(true)
    expect(urls.filter((url) => url.includes('/animales/')).length).toBeLessThanOrEqual(2)
  })

  it('los fondos curados de las plantillas tienen lugar garantizado', async () => {
    const gamer = await buildPlannerContext({
      query: 'algo bien gamer oscuro',
      loadItems: async () => fakeItems(),
    })
    const gamerUrls = gamer.assets.map((asset) => asset.url)
    expect(gamerUrls).toContain(CURATED_FONDOS[0]!.url)

    const other = await buildPlannerContext({
      query: 'cumpleanos infantil',
      loadItems: async () => fakeItems(),
    })
    const curatedUrls = new Set(CURATED_FONDOS.map((entry) => entry.url))
    expect(other.assets.some((asset) => curatedUrls.has(asset.url))).toBe(true)
  })

  it('sin pedido también reparte por tipos y subtemas, no corta el índice', async () => {
    const ctx = await buildPlannerContext({ loadItems: async () => fakeItems() })
    const counts = kindsOf(ctx.assets)
    expect(counts.fondo ?? 0).toBeGreaterThanOrEqual(2)
    expect(counts.marco ?? 0).toBeGreaterThanOrEqual(2)
    const gamerSubs = new Set(
      ctx.assets
        .filter((asset) => asset.url.includes('gamer-elementos'))
        .map((asset) => asset.url.split('/')[4]),
    )
    expect(gamerSubs.size).toBeGreaterThanOrEqual(1)
  })
})

describe('Etapa 2 — dimensiones reales de los assets', () => {
  it('clasifica la orientación por medidas reales', () => {
    expect(orientationOf(1920, 1080)).toBe('horizontal')
    expect(orientationOf(1080, 1920)).toBe('vertical')
    expect(orientationOf(1080, 1080)).toBe('cuadrada')
    expect(orientationOf(1000, 900)).toBe('cuadrada')
    expect(orientationOf(undefined, 100)).toBeUndefined()
  })

  it('la orientación deseada sale del pedido o del preset', () => {    expect(desiredOrientationFor('una historia para instagram', 1080, 1080)).toBe('vertical')
    expect(desiredOrientationFor('miniatura de youtube', 1080, 1080)).toBe('horizontal')
    expect(desiredOrientationFor('un flyer', 1080, 1920)).toBe('vertical')
    expect(desiredOrientationFor('un flyer', 1920, 1080)).toBe('horizontal')
    expect(desiredOrientationFor('un posteo', 1080, 1080)).toBe('cuadrada')
  })

  it('Etapa 6: luminancia, tono deseado y orientación del sujeto', () => {
    expect(luminanceOf([0, 0, 0])).toBe(0)
    expect(luminanceOf([255, 255, 255])).toBeCloseTo(1)
    expect(luminanceOf(undefined)).toBeUndefined()
    expect(desiredToneFor('un fondo oscuro de noche')).toBe('oscuro')
    expect(desiredToneFor('una tarjeta clara y delicada')).toBe('claro')
    expect(desiredToneFor('un flyer gamer')).toBeUndefined()
    // Lienzo cuadrado pero sujeto vertical: manda el sujeto.
    expect(
      subjectOrientationOf(
        item('packs/elementos/x.png', 'Elementos', 'x', {
          width: 768, height: 768, bbox: [0.4, 0.05, 0.6, 0.95],
        }),
      ),
    ).toBe('vertical')
    const asset = toPlannerAsset(
      item('packs/fondos/gamer-fondos/01_Geometricos/fondo.jpg', 'Fondos', 'fondos-100', {
        width: 1080, height: 1920, avg: [240, 240, 240], bbox: [0, 0, 1, 1],
      }),
    )
    expect(asset.avg).toEqual([240, 240, 240])
    expect(asset.luminance).toBeGreaterThan(0.8)
    expect(asset.bbox).toEqual([0, 0, 1, 1])
  })

  it('Etapa 6: para un fondo oscuro elige primero el fondo de luminancia baja', async () => {
    const items = [
      item('packs/fondos/fondos-100/01_Geometricos/fondo_claro.jpg', 'Fondos', 'fondos-100', { width: 1080, height: 1080, avg: [240, 240, 240] }),
      item('packs/fondos/fondos-100/01_Geometricos/fondo_neutro.jpg', 'Fondos', 'fondos-100', { width: 1080, height: 1080, avg: [18, 18, 25] }),
    ]
    const ctx = await buildPlannerContext({
      query: 'un fondo gamer oscuro',
      loadItems: async () => items,
    })
    const fondos = ctx.assets.filter((asset) => asset.kind === 'fondo')
    expect(fondos[0]?.url).toContain('fondo_neutro')
    expect(fondos[0]?.luminance).toBeLessThan(0.1)
  })

  it('para una historia elige primero el fondo vertical y marca medidas/alfa', async () => {
    const items = [
      item('packs/fondos/gamer-fondos/horizontal/fondo_gamer_horizontal.jpg', 'Fondos', 'gamer-fondos', { width: 1920, height: 1080 }),
      item('packs/fondos/gamer-fondos/vertical/fondo_gamer_vertical.jpg', 'Fondos', 'gamer-fondos', { width: 1080, height: 1920 }),
      item('packs/elementos/gamer-elementos/mando.png', 'Elementos', 'gamer-elementos', { width: 768, height: 768, alpha: true }),
    ]
    const ctx = await buildPlannerContext({
      query: 'una historia gamer vertical',
      loadItems: async () => items,
    })
    const fondos = ctx.assets.filter((asset) => asset.kind === 'fondo')
    expect(fondos[0]?.url).toContain('fondo_gamer_vertical')
    expect(fondos[0]).toMatchObject({ width: 1080, height: 1920, orientation: 'vertical' })
    const hero = ctx.assets.find((asset) => asset.url.includes('mando.png'))
    expect(hero).toMatchObject({ width: 768, height: 768, orientation: 'cuadrada', alpha: true })
  })

  it('si piden sticker transparente, el PNG con alfa queda seleccionado', async () => {
    const items = [
      item('packs/elementos/gamer-elementos/mando.png', 'Elementos', 'gamer-elementos', { width: 768, height: 768, alpha: true }),
      item('packs/elementos/gamer-elementos/foto.jpg', 'Elementos', 'gamer-elementos', { width: 768, height: 768 }),
    ]
    const ctx = await buildPlannerContext({
      query: 'un sticker transparente gamer',
      loadItems: async () => items,
    })
    expect(ctx.assets.some((asset) => asset.alpha === true)).toBe(true)
  })

  it('el manifiesto real trae medidas de los 2.881 assets (encabezados, sin decodificar)', () => {
    const raw = readFileSync(join(process.cwd(), 'public', 'packs-manifest.json'), 'utf8')
    const items = JSON.parse(raw) as Array<Record<string, unknown>>
    expect(items).toHaveLength(2881)
    for (const item of items) {
      expect(typeof item.width).toBe('number')
      expect(typeof item.height).toBe('number')
      expect(item.width as number).toBeGreaterThan(0)
      expect(item.height as number).toBeGreaterThan(0)
    }
    const fondos = items.filter((item) => item.folder === 'Fondos')
    expect(fondos.every((item) => item.width === 1080)).toBe(true)
    const pngs = items.filter((item) => String(item.url).endsWith('.png'))
    expect(pngs.length).toBeGreaterThan(0)
    expect(pngs.every((item) => item.alpha === true)).toBe(true)
    // Etapa 6A: color promedio medido en todos y bbox de sujeto en PNG/SVG.
    expect(items.every((item) => Array.isArray(item.avg) && (item.avg as unknown[]).length === 3)).toBe(true)
    expect(pngs.every((item) => Array.isArray(item.bbox))).toBe(true)
    for (const item of pngs) {
      const bbox = item.bbox as number[]
      expect(bbox[0]).toBeGreaterThanOrEqual(0)
      expect(bbox[2]).toBeLessThanOrEqual(1)
      expect(bbox[2]).toBeGreaterThan(bbox[0]!)
    }
  })
})

describe('Etapa 4 — máscaras y borde hermano', () => {
  it('clasifica las máscaras SVG como mascara y no toca PNGs llamados mascara', () => {
    expect(
      classifyAsset(item('packs/marcos/collage-marcos/botanico/f061/mascara.svg', 'Marcos', 'collage-marcos')),
    ).toBe('mascara')
    expect(
      classifyAsset(
        item('packs/elementos/profesiones/02_soldadura_y_metalurgia/23_mascara_guantes.png', 'Elementos', 'profesiones'),
      ),
    ).toBe('elemento')
    expect(
      classifyAsset(item('packs/marcos/collage-marcos/botanico/f061/borde.svg', 'Marcos', 'collage-marcos')),
    ).toBe('marco')
  })

  it('la selección incluye máscaras con cupo chico y trae el borde hermano', async () => {
    const ctx = await buildPlannerContext({
      query: 'invitación botanica con foto',
      loadItems: async () => fakeItems(),
    })
    const mascara = ctx.assets.find(
      (asset) => asset.kind === 'mascara' && asset.url.includes('botanico/f061'),
    )
    expect(mascara).toBeTruthy()
    const sibling = ctx.assets.find(
      (asset) => asset.url === 'packs/marcos/collage-marcos/botanico/f061/borde.svg',
    )
    expect(sibling?.kind).toBe('marco')
    expect(ctx.assets.filter((asset) => asset.kind === 'mascara').length).toBeLessThanOrEqual(4)
  })

  it('el borde hermano entra aunque el cupo de marcos lo haya dejado afuera', async () => {
    const marco = (n: number) =>
      item(`packs/marcos/collage-marcos/botanico/f00${n}/borde.svg`, 'Marcos', 'collage-marcos')
    const items = [
      item('packs/marcos/collage-marcos/botanico/f061/mascara.svg', 'Marcos', 'collage-marcos'),
      marco(1),
      marco(2),
      marco(3),
      marco(4),
      // El hermano va último: sin la garantía Etapa 4 quedaría afuera del cupo.
      item('packs/marcos/collage-marcos/botanico/f061/borde.svg', 'Marcos', 'collage-marcos'),
    ]
    const ctx = await buildPlannerContext({
      query: 'botanico',
      maxAssets: 12,
      loadItems: async () => items,
    })
    expect(ctx.assets.some((asset) => asset.kind === 'mascara')).toBe(true)
    expect(
      ctx.assets.some((asset) => asset.url.endsWith('botanico/f061/borde.svg')),
    ).toBe(true)
  })
})

describe('prompt Fase A — receta y arquetipos', () => {
  const context: PlannerContextData = {
    presetId: 'ig-post',
    presetLabel: 'Publicación de Instagram',
    presetWidth: 1080,
    presetHeight: 1080,
    assets: [
      {
        url: 'packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg',
        name: 'Cyberpunk 01',
        folder: 'Fondos',
        pack: 'gamer-fondos',
        theme: 'Cyberpunk',
        kind: 'fondo',
        style: 'Neon',
        width: 1080,
        height: 1920,
        orientation: 'vertical',
      },
      {
        url: 'packs/elementos/gastronomia/png/gastronomia_001.png',
        name: 'gastronomia 001',
        folder: 'Elementos',
        pack: 'gastronomia',
        theme: 'Gastronomia',
        kind: 'elemento',
        width: 768,
        height: 768,
        orientation: 'cuadrada',
        alpha: true,
      },
    ],
    animationIds: ['pop', 'fade'],
    fontRoles: [{ role: 'display', font: 'Anton (títulos fuertes)' }],
  }

  it('incluye receta de capas, arquetipos, presets y assets por rol', () => {
    const messages = buildPlannerMessages('un flyer gamer', context, undefined, 3)
    const system = messages[0]!.content
    expect(system).toContain('VELO DE LECTURA')
    expect(system).toContain('Arquetipo 1')
    expect(system).toContain('Foto impactante')
    expect(system).toContain('Editorial claro')
    expect(system).toContain('flyer-a4')
    expect(system).toContain('ig-post')
    expect(system).toContain('FONDOS')
    expect(system).toContain('packs/fondos/gamer-fondos/04_Cyberpunk/031_Cyberpunk_01.jpg')
    expect(system).toContain('packs/elementos/gastronomia/png/gastronomia_001.png')
    expect(system).toContain('pop')
    expect(system).toContain('$acento')
    // Etapa 1: herramientas visuales nuevas anunciadas con criterio.
    expect(system).toContain('EFECTOS CON CRITERIO')
    expect(system).toContain('rotation')
    expect(system).toContain('tracking')
    expect(system).toContain('fillImage')
    expect(system).toContain('condensed')
    expect(system).toContain('Bebas Neue')
    // Etapa 2: medidas y transparencia en las líneas de assets.
    expect(system).toContain('1080x1920 vertical')
    expect(system).toContain('768x768 cuadrada')
    expect(system).toContain('con alfa')
    // Etapa 4: grupos, máscaras y receta por categoría en el contrato.
    expect(system).toContain('"kind": "group"')
    expect(system).toContain('MÁSCARAS')
    expect(system).toContain('"mask"')
  })

  it('el contexto anuncia los roles de fuente nuevos', async () => {
    const ctx = await buildPlannerContext({ loadItems: async () => fakeItems() })
    const roles = ctx.fontRoles.map((entry) => entry.role)
    expect(roles).toContain('condensed')
    expect(roles).toContain('elegant')
    expect(roles).toContain('script')
  })
})
