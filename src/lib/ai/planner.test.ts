import { describe, expect, it } from 'vitest'
import { planDesigns, reviseProposal } from './planner'
import { AiProviderError, type AiProvider, type PlanRequest } from './provider'
import type { PlannerContextData } from './context'
import type { CompileContext } from './layout'

class FakeProvider implements AiProvider {
  readonly id = 'fake'
  calls: PlanRequest[] = []
  private readonly queue: Array<unknown | Error>

  constructor(queue: Array<unknown | Error>) {
    this.queue = [...queue]
  }

  async plan(request: PlanRequest): Promise<unknown> {
    this.calls.push(request)
    const next = this.queue.shift()
    if (next instanceof Error) throw next
    if (next === undefined) throw new AiProviderError('sin respuestas programadas', 'empty')
    return next
  }
}

const context: PlannerContextData = {
  presetId: 'ig-post',
  presetLabel: 'Publicación de Instagram',
  presetWidth: 1080,
  presetHeight: 1080,
  assets: [
    {
      url: 'packs/elementos/gastronomia/png/gastronomia_001.png',
      name: 'gastronomia 001',
      folder: 'Elementos',
      pack: 'gastronomia',
      theme: 'Gastronomia',
    },
  ],
  animationIds: ['pop', 'fade'],
  fontRoles: [{ role: 'display', font: 'Anton (títulos fuertes)' }],
}

const compileCtx: Pick<CompileContext, 'measureImage' | 'fetchText' | 'baseUrl'> = {
  baseUrl: '/',
  measureImage: async () => ({ width: 2000, height: 1000 }),
  fetchText: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>',
}

const validSpec = (text: string, name = 'Propuesta') => ({
  name,
  presetId: 'ig-post',
  background: { color: '#14101f' },
  pages: [
    {
      elements: [
        { kind: 'text', text, role: 'title', rect: { x: 0.1, y: 0.15, w: 0.8, h: 0.25 }, color: '#ffffff' },
        {
          kind: 'image',
          asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
          rect: { x: 0.3, y: 0.5, w: 0.4, h: 0.35 },
          frame: 'circle',
        },
      ],
    },
  ],
})

describe('planner de GENA AI', () => {
  it('devuelve propuestas compiladas y válidas', async () => {
    const provider = new FakeProvider([
      { proposals: [validSpec('Hola', 'Una'), validSpec('Chau', 'Dos')] },
    ])
    const result = await planDesigns('un flyer copado', { provider, context, compileCtx })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.proposals).toHaveLength(2)
    expect(result.attempts).toBe(1)
    expect(result.proposals[0]!.doc.name).toBe('Una')
    expect(result.proposals[0]!.doc.pages[0]!.nodes.map((n) => n.type)).toContain('text')
  })

  it('descarta la propuesta inválida y conserva la válida', async () => {
    const provider = new FakeProvider([
      {
        proposals: [
          { name: 'Mala', presetId: 'no-existe', pages: [{ elements: [] }] },
          validSpec('Buena'),
        ],
      },
    ])
    const result = await planDesigns('algo lindo', { provider, context, compileCtx })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.proposals).toHaveLength(1)
    expect(result.proposals[0]!.doc.name).toBe('Propuesta')
  })

  it('reintenta una vez corrigiendo el error anterior', async () => {
    const provider = new FakeProvider([
      { proposals: [{ name: 'Mala', presetId: 'no-existe', pages: [{ elements: [] }] }] },
      { proposals: [validSpec('Ahora sí')] },
    ])
    const result = await planDesigns('algo lindo', { provider, context, compileCtx })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.attempts).toBe(2)
    expect(provider.calls).toHaveLength(2)
    expect(provider.calls[1]!.messages[1]!.content).toContain('problemas')
  })

  it('rechaza assets inventados aunque el modelo los proponga', async () => {
    const inventada = validSpec('Hola')
    ;(inventada.pages[0]!.elements[1] as { asset: string }).asset =
      'packs/elementos/inventado.png'
    const provider = new FakeProvider([{ proposals: [inventada] }, { proposals: [inventada] }])
    const result = await planDesigns('algo lindo', { provider, context, compileCtx })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(' ')).toContain('no autorizado')
    expect(provider.calls).toHaveLength(2)
  })

  it('reporta el error del proveedor sin explotar', async () => {
    const provider = new FakeProvider([
      new AiProviderError('No se pudo contactar al proveedor: fetch failed', 'network'),
      new AiProviderError('No se pudo contactar al proveedor: fetch failed', 'network'),
    ])
    const result = await planDesigns('algo lindo', { provider, context, compileCtx })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(' ')).toContain('contactar')
    expect(provider.calls).toHaveLength(2)
  })

  it('un 503 del proveedor da un mensaje simple, sin duplicar el JSON crudo', async () => {
    const provider = new FakeProvider([
      new AiProviderError('El proveedor respondió HTTP 503: {"error":{"message":"high demand"}}', 'http'),
      new AiProviderError('El proveedor respondió HTTP 503: {"error":{"message":"high demand"}}', 'http'),
    ])
    const result = await planDesigns('un flyer', { provider, context, compileCtx })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(provider.calls).toHaveLength(2)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('mucha demanda')
    expect(result.errors[0]).not.toContain('high demand')
  })

  it('un 503 transitorio se reintenta tras la espera y puede funcionar', async () => {
    const provider = new FakeProvider([
      new AiProviderError('El proveedor respondió HTTP 503: {"error":{"message":"high demand"}}', 'http'),
      { proposals: [validSpec('Ahora sí', 'Ahora sí')] },
    ])
    const result = await planDesigns('un flyer', { provider, context, compileCtx })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(provider.calls).toHaveLength(2)
    expect(result.proposals[0]!.doc.name).toBe('Ahora sí')
    expect(result.attempts).toBe(2)
  })

  it('con pedido vacío no llama al proveedor', async () => {
    const provider = new FakeProvider([])
    const result = await planDesigns('   ', { provider, context, compileCtx })
    expect(result.ok).toBe(false)
    expect(provider.calls).toHaveLength(0)
  })

  it('respeta el tope de propuestas', async () => {
    const provider = new FakeProvider([
      { proposals: [validSpec('Uno'), validSpec('Dos'), validSpec('Tres')] },
    ])
    const result = await planDesigns('algo lindo', {
      provider,
      context,
      compileCtx,
      maxProposals: 2,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.proposals).toHaveLength(2)
  })

  it('el prompt incluye assets autorizados y animaciones permitidas', async () => {
    const provider = new FakeProvider([{ proposals: [validSpec('Hola')] }])
    await planDesigns('algo lindo', { provider, context, compileCtx })
    const system = provider.calls[0]!.messages[0]!.content
    expect(system).toContain('packs/elementos/gastronomia/png/gastronomia_001.png')
    expect(system).toContain('pop')
    expect(system).toContain('ig-post')
  })

  it('ordena las propuestas por puntaje visual de mayor a menor', async () => {
    const poor = {
      name: 'Pobre',
      presetId: 'ig-post',
      background: { color: '#ffffff' },
      pages: [{
        elements: [
          { kind: 'text', text: 'hola', role: 'body', color: '#eeeeee', rect: { x: 0.4, y: 0.45, w: 0.2, h: 0.05 } },
        ],
      }],
    }
    const rich = {
      name: 'Rica',
      presetId: 'ig-post',
      background: { color: '#14101f' },
      palette: { acento: '#ffd23f', texto: '#ffffff' },
      pages: [{
        elements: [
          {
            kind: 'text', text: 'GRAN TORNEO', role: 'title', color: '$texto', scale: 1.6,
            shadow: { color: '#00000066', blur: 0.02, offsetY: 0.015 },
            rect: { x: 0.08, y: 0.12, w: 0.84, h: 0.18 },
          },
          {
            kind: 'image', asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
            rect: { x: 0.28, y: 0.38, w: 0.44, h: 0.36 }, fit: 'contain',
            shadow: { color: '#00000066', blur: 0.04, offsetY: 0.02 },
          },
          {
            kind: 'text', text: 'Premios en efectivo', role: 'subtitle', color: '$texto',
            rect: { x: 0.15, y: 0.78, w: 0.7, h: 0.07 },
          },
          { kind: 'shape', shape: 'rect', fill: '$acento', radius: 40, rotation: -3, rect: { x: 0.32, y: 0.88, w: 0.36, h: 0.06 } },
          {
            kind: 'text', text: 'SÁBADO 20 HS', role: 'body', color: '#14101f', weight: 700, rotation: -3,
            rect: { x: 0.32, y: 0.895, w: 0.36, h: 0.04 },
          },
          { kind: 'shape', shape: 'star', fill: '$acento', rotation: 18, rect: { x: 0.85, y: 0.6, w: 0.09, h: 0.11 } },
        ],
      }],
    }
    const provider = new FakeProvider([{ proposals: [poor, rich] }])
    const result = await planDesigns('un flyer', { provider, context, compileCtx })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.proposals).toHaveLength(2)
    expect(result.proposals[0]!.doc.name).toBe('Rica')
    expect(result.proposals[1]!.doc.name).toBe('Pobre')
    expect(result.proposals[0]!.score.total).toBeGreaterThan(result.proposals[1]!.score.total)
    expect(result.proposals[0]!.score.breakdown.protagonismo).toBeGreaterThanOrEqual(50)
    expect(result.proposals[1]!.warnings.join(' ')).toContain('Contraste bajo')
  })

  const poorSpec = {
    name: 'Pobre',
    presetId: 'ig-post',
    background: { color: '#ffffff' },
    pages: [{
      elements: [
        { kind: 'text', text: 'hola', role: 'body', color: '#eeeeee', rect: { x: 0.4, y: 0.45, w: 0.2, h: 0.05 } },
      ],
    }],
  }
  const richSpec = (name: string) => ({
    name,
    presetId: 'ig-post',
    background: { color: '#14101f' },
    palette: { acento: '#ffd23f', texto: '#ffffff' },
    pages: [{
      elements: [
        {
          kind: 'text', text: 'GRAN TORNEO', role: 'title', color: '$texto', scale: 1.6,
          shadow: { color: '#00000066', blur: 0.02, offsetY: 0.015 },
          rect: { x: 0.08, y: 0.12, w: 0.84, h: 0.18 },
        },
        {
          kind: 'image', asset: 'packs/elementos/gastronomia/png/gastronomia_001.png',
          rect: { x: 0.28, y: 0.38, w: 0.44, h: 0.36 }, fit: 'contain',
          shadow: { color: '#00000066', blur: 0.04, offsetY: 0.02 },
        },
        { kind: 'text', text: 'Premios en efectivo', role: 'subtitle', color: '$texto', rect: { x: 0.15, y: 0.78, w: 0.7, h: 0.07 } },
        { kind: 'shape', shape: 'rect', fill: '$acento', radius: 40, rotation: -3, rect: { x: 0.32, y: 0.88, w: 0.36, h: 0.06 } },
        { kind: 'text', text: 'SÁBADO 20 HS', role: 'body', color: '#14101f', weight: 700, rotation: -3, rect: { x: 0.32, y: 0.895, w: 0.36, h: 0.04 } },
        { kind: 'shape', shape: 'star', fill: '$acento', rotation: 18, rect: { x: 0.85, y: 0.6, w: 0.09, h: 0.11 } },
      ],
    }],
  })

  it('Etapa 5: si puntúa flojo, reintenta con la corrección y gana la mejor versión', async () => {
    const provider = new FakeProvider([
      { proposals: [poorSpec] },
      { proposals: [richSpec('Rica')] },
    ])
    const result = await planDesigns('un flyer', { provider, context, compileCtx })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(provider.calls).toHaveLength(2)
    expect(provider.calls[1]!.messages[1]!.content).toContain('Revisión de calidad')
    expect(result.proposals[0]!.doc.name).toBe('Rica')
    expect(result.attempts).toBe(2)
  })

  it('Etapa 5: si el segundo intento falla, se conserva lo mejor del primero', async () => {
    const provider = new FakeProvider([
      { proposals: [poorSpec] },
      new Error('se cortó la conexión'),
    ])
    const result = await planDesigns('un flyer', { provider, context, compileCtx })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(provider.calls).toHaveLength(2)
    expect(result.proposals).toHaveLength(1)
    expect(result.proposals[0]!.doc.name).toBe('Pobre')
    expect(result.attempts).toBe(1)
  })

  it('Etapa 5: ante duplicadas prefiere la firma distinta y deja la duplicada última', async () => {
    const tres = {
      ...validSpec('Hola', 'Tres'),
      background: { gradient: { from: '#000000', to: '#7c5cff', angle: 90 } },
    }
    const provider = new FakeProvider([
      { proposals: [validSpec('Hola', 'Una'), validSpec('Chau', 'Dos'), tres] },
    ])
    const result = await planDesigns('algo lindo', { provider, context, compileCtx })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.proposals.map((p) => p.doc.name)).toEqual(['Una', 'Tres', 'Dos'])
    expect(provider.calls).toHaveLength(1)
  })

  it('Etapa 6B: reviseProposal aplica la instrucción conservando assets de la base', async () => {
    const first = new FakeProvider([{ proposals: [richSpec('Rica')] }])
    const planned = await planDesigns('un flyer', { provider: first, context, compileCtx })
    expect(planned.ok).toBe(true)
    if (!planned.ok) return
    const base = planned.proposals[0]!

    const adjusted = richSpec('Rica ajustada')
    const provider = new FakeProvider([{ proposals: [adjusted] }])
    // Contexto vacío a propósito: el asset de la base se conserva por la whitelist unión.
    const emptyContext = { ...context, assets: [] }
    const result = await reviseProposal(base, 'título más grande', {
      provider,
      context: emptyContext,
      compileCtx,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.proposals[0]!.doc.name).toBe('Rica ajustada')
    expect(provider.calls[0]!.messages[0]!.content).toContain('Spec base actual')
    expect(provider.calls[0]!.messages[1]!.content).toContain('título más grande')
  })
})
