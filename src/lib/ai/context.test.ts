import { describe, expect, it } from 'vitest'
import type { PackItem } from '../packs'
import { CURATED_FONDOS, buildPlannerContext, tokenizeQuery } from './context'
import { buildPlannerMessages } from './prompt'
import type { PlannerContextData } from './context'

function item(url: string, folder: string, pack: string): PackItem {
  const name = url.split('/').pop()?.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' ') ?? url
  return { url, name, folder, pack, search: `${folder} ${pack} ${url} ${name}` }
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
  // Máscaras de collage: no son decoración y no deben llegar al modelo.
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
    // Sin máscaras de collage.
    expect(urls.some((url) => url.includes('mascara'))).toBe(false)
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
      },
      {
        url: 'packs/elementos/gastronomia/png/gastronomia_001.png',
        name: 'gastronomia 001',
        folder: 'Elementos',
        pack: 'gastronomia',
        theme: 'Gastronomia',
        kind: 'elemento',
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
  })

  it('el contexto anuncia los roles de fuente nuevos', async () => {
    const ctx = await buildPlannerContext({ loadItems: async () => fakeItems() })
    const roles = ctx.fontRoles.map((entry) => entry.role)
    expect(roles).toContain('condensed')
    expect(roles).toContain('elegant')
    expect(roles).toContain('script')
  })
})
