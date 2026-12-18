import { describe, expect, it } from 'vitest'
import { AiProviderError, type FetchFn } from './provider'
import { ServerProvider } from './providers'

const fakeFetch =
  (impl: (url: string, init: RequestInit) => Promise<unknown>): FetchFn =>
  (async (input: string | URL | Request, init?: RequestInit) =>
    impl(String(input), init ?? {})) as FetchFn

describe('ServerProvider (Etapa 7)', () => {
  it('manda el pedido a /api/plan y devuelve el JSON ya parseado', async () => {
    let seenUrl = ''
    let seenBody: { messages?: unknown; maxTokens?: number } = {}
    const fetchFn = fakeFetch(async (url, init) => {
      seenUrl = url
      seenBody = JSON.parse(String(init.body ?? '{}')) as typeof seenBody
      return {
        ok: true,
        status: 200,
        json: async () => ({ proposals: [{ name: 'X' }] }),
      }
    })
    const provider = new ServerProvider({ baseUrl: 'https://genag.example/', fetchFn })
    const result = await provider.plan({
      messages: [{ role: 'user', content: 'hola' }],
      maxTokens: 2048,
    })
    expect(seenUrl).toBe('https://genag.example/api/plan')
    expect(seenBody.maxTokens).toBe(2048)
    expect(result).toEqual({ proposals: [{ name: 'X' }] })
  })

  it('sin base usa el mismo origen (/api/plan)', async () => {
    let seenUrl = ''
    const fetchFn = fakeFetch(async (url) => {
      seenUrl = url
      return { ok: true, status: 200, json: async () => ({ ok: true }) }
    })
    const provider = new ServerProvider({ fetchFn })
    await provider.plan({ messages: [{ role: 'user', content: 'hola' }] })
    expect(seenUrl.endsWith('/api/plan')).toBe(true)
  })

  it('un 503 del servidor llega como error http con el código visible', async () => {
    const fetchFn = fakeFetch(async () => ({
      ok: false,
      status: 503,
      text: async () => '{"error":"Todos los proveedores están ocupados"}',
    }))
    const provider = new ServerProvider({ fetchFn })
    await expect(
      provider.plan({ messages: [{ role: 'user', content: 'hola' }] }),
    ).rejects.toMatchObject({ code: 'http' } satisfies Partial<AiProviderError>)
    await expect(
      provider.plan({ messages: [{ role: 'user', content: 'hola' }] }),
    ).rejects.toThrow(/HTTP 503/)
  })
})
