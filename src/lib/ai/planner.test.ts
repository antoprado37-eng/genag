import { describe, expect, it } from 'vitest'
import { planDesigns } from './planner'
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
    expect(provider.calls[1]!.messages[1]!.content).toContain('no compiló')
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
})
