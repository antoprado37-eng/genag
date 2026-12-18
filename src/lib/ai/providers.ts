import {
  AiProviderError,
  type AiProvider,
  type FetchFn,
  type PlanRequest,
} from './provider'

/**
 * GENA AI — proveedores concretos, todos compatibles con la API de chat
 * de OpenAI (`POST {baseUrl}/chat/completions`, salida JSON).
 *
 * - OllamaProvider: modelo local en la PC del usuario (sin clave, sin
 *   costo). Requiere Ollama corriendo con CORS abierto a este origen
 *   (variable `OLLAMA_ORIGINS` en el servidor de Ollama).
 * - ByokProvider: el usuario aporta su clave (free tier de Groq,
 *   Gemini, OpenRouter…). La clave NO se guarda en el repo ni en el
 *   bundle: vive solo en la sesión/dispositivo y viaja en el header.
 *   Ejemplos de configuración:
 *     Groq:        baseUrl 'https://api.groq.com/openai/v1', modelo 'openai/gpt-oss-120b'
 *     OpenRouter:  baseUrl 'https://openrouter.ai/api/v1',  modelo '<id>:free'
 *     Gemini:      baseUrl 'https://generativelanguage.googleapis.com/v1beta/openai', modelo 'gemini-2.5-flash'
 *
 * A futuro, el mismo contrato sirve para un proxy propio (Cloudflare
 * Worker) con la clave solo en el servidor (ver SECURITY.md / .env.example).
 */

const DEFAULT_TIMEOUT_MS = 45_000
const DEFAULT_MAX_TOKENS = 4096

type OpenAiCompatibleConfig = {
  baseUrl: string
  model: string
  apiKey?: string
  fetchFn?: FetchFn
  defaultTimeoutMs?: number
}

async function requestChatJson(
  config: OpenAiCompatibleConfig,
  request: PlanRequest,
): Promise<unknown> {
  const fetchFn = config.fetchFn ?? fetch
  const timeoutMs = request.timeoutMs ?? config.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs)
  const onExternalAbort = () => controller.abort(request.signal?.reason)
  request.signal?.addEventListener('abort', onExternalAbort, { once: true })

  try {
    const response = await fetchFn(
      `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: config.model,
          messages: request.messages,
          temperature: request.temperature ?? 0.7,
          max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      },
    )
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new AiProviderError(
        `El proveedor respondió HTTP ${response.status}${detail ? `: ${detail.slice(0, 400)}` : ''}`,
        'http',
      )
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>
    }
    const content = data.choices?.[0]?.message?.content
    if (!content) {
      throw new AiProviderError('El proveedor no devolvió contenido', 'empty')
    }
    try {
      return JSON.parse(content) as unknown
    } catch {
      throw new AiProviderError('La respuesta del modelo no es JSON válido', 'invalid-json')
    }
  } catch (error) {
    if (error instanceof AiProviderError) throw error
    if ((error as Error)?.name === 'AbortError') {
      throw new AiProviderError(`Tiempo de espera agotado (${timeoutMs} ms)`, 'timeout')
    }
    throw new AiProviderError(
      `No se pudo contactar al proveedor: ${(error as Error)?.message ?? String(error)}`,
      'network',
    )
  } finally {
    clearTimeout(timer)
    request.signal?.removeEventListener('abort', onExternalAbort)
  }
}

export type OllamaOptions = {
  baseUrl?: string
  model?: string
  fetchFn?: FetchFn
  defaultTimeoutMs?: number
}

/** IA local en la PC del usuario (Ollama). Sin clave y sin costo. */
export class OllamaProvider implements AiProvider {
  readonly id = 'ollama'
  private readonly baseUrl: string
  private readonly model: string
  private readonly fetchFn?: FetchFn
  private readonly defaultTimeoutMs?: number

  constructor(options: OllamaOptions = {}) {
    this.baseUrl = options.baseUrl ?? 'http://localhost:11434/v1'
    this.model = options.model ?? 'qwen2.5:7b'
    this.fetchFn = options.fetchFn
    this.defaultTimeoutMs = options.defaultTimeoutMs
  }

  plan(request: PlanRequest): Promise<unknown> {
    return requestChatJson(
      {
        baseUrl: this.baseUrl,
        model: this.model,
        fetchFn: this.fetchFn,
        defaultTimeoutMs: this.defaultTimeoutMs,
      },
      request,
    )
  }
}

export type ServerOptions = {
  /** Base del servidor propio (Worker). Vacía = mismo origen (`/api/plan`). */
  baseUrl?: string
  fetchFn?: FetchFn
  defaultTimeoutMs?: number
}

/**
 * Etapa 7: servidor intermedio propio (Cloudflare Worker en `server/`).
 * La clave vive solo en el servidor; acá no viaja ninguna credencial.
 * El servidor responde con el mismo JSON que devuelve el modelo.
 */
export class ServerProvider implements AiProvider {
  readonly id = 'server'
  private readonly url: string
  private readonly fetchFn?: FetchFn
  private readonly defaultTimeoutMs?: number

  constructor(options: ServerOptions = {}) {
    const base = (options.baseUrl ?? '').trim().replace(/\/+$/, '')
    this.url = !base
      ? (typeof window !== 'undefined' ? `${window.location.origin}/api/plan` : '/api/plan')
      : base.endsWith('/api/plan')
        ? base
        : `${base}/api/plan`
    this.fetchFn = options.fetchFn
    this.defaultTimeoutMs = options.defaultTimeoutMs
  }

  async plan(request: PlanRequest): Promise<unknown> {
    const fetchFn = this.fetchFn ?? fetch
    const timeoutMs = request.timeoutMs ?? this.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs)
    const onExternalAbort = () => controller.abort(request.signal?.reason)
    request.signal?.addEventListener('abort', onExternalAbort, { once: true })
    try {
      const response = await fetchFn(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: request.messages,
          temperature: request.temperature ?? 0.7,
          maxTokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
        }),
        signal: controller.signal,
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        throw new AiProviderError(
          `El proveedor respondió HTTP ${response.status}${detail ? `: ${detail.slice(0, 400)}` : ''}`,
          'http',
        )
      }
      try {
        return (await response.json()) as unknown
      } catch {
        throw new AiProviderError('La respuesta del servidor no es JSON válido', 'invalid-json')
      }
    } catch (error) {
      if (error instanceof AiProviderError) throw error
      if ((error as Error)?.name === 'AbortError') {
        throw new AiProviderError(`Tiempo de espera agotado (${timeoutMs} ms)`, 'timeout')
      }
      throw new AiProviderError(
        `No se pudo contactar al servidor de IA: ${(error as Error)?.message ?? String(error)}`,
        'network',
      )
    } finally {
      clearTimeout(timer)
      request.signal?.removeEventListener('abort', onExternalAbort)
    }
  }
}

export type ByokOptions = {
  baseUrl: string
  model: string
  apiKey: string
  fetchFn?: FetchFn
  defaultTimeoutMs?: number
}

/**
 * Proveedor con la clave del usuario (BYOK). La clave se usa solo para
 * armar el header de esta sesión; nunca se persiste en el repo.
 */
export class ByokProvider implements AiProvider {
  readonly id = 'byok'
  private readonly config: OpenAiCompatibleConfig

  constructor(options: ByokOptions) {
    if (!options.apiKey.trim()) {
      throw new AiProviderError(
        'Falta la clave del proveedor. Cargala en los ajustes de IA (solo vive en este dispositivo).',
        'missing-key',
      )
    }
    this.config = {
      baseUrl: options.baseUrl,
      model: options.model,
      apiKey: options.apiKey.trim(),
      fetchFn: options.fetchFn,
      defaultTimeoutMs: options.defaultTimeoutMs,
    }
  }

  plan(request: PlanRequest): Promise<unknown> {
    return requestChatJson(this.config, request)
  }
}
