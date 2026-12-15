/**
 * GENA AI — contrato del proveedor de IA.
 *
 * El planner solo conoce esta interfaz: pide un JSON (las propuestas de
 * diseño) y recibe datos ya parseados. El proveedor concreto (Ollama
 * local, clave del usuario BYOK, o un proxy propio a futuro) vive en
 * `providers.ts`. Ninguna clave debe llegar nunca al bundle: en modo
 * BYOK la clave vive solo en el dispositivo del usuario; en modo proxy
 * ni siquiera existe en el cliente.
 */

export type AiMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export type PlanRequest = {
  messages: AiMessage[]
  /** Variedad entre propuestas (0..1). */
  temperature?: number
  /** Tope de tokens de salida. */
  maxTokens?: number
  /** Timeout por intento en milisegundos. */
  timeoutMs?: number
  signal?: AbortSignal
}

export interface AiProvider {
  readonly id: string
  /** Devuelve el JSON ya parseado de la respuesta del modelo. */
  plan(request: PlanRequest): Promise<unknown>
}

export type FetchFn = typeof fetch

export class AiProviderError extends Error {
  readonly code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'AiProviderError'
    this.code = code
  }
}
