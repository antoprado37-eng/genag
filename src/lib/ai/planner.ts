import { z } from 'zod'
import type { DesignDocument } from '../document/schema'
import { compileDesign, type CompileContext, type DesignSpec } from './layout'
import type { AiProvider } from './provider'
import { AiProviderError } from './provider'
import { allowedAssetSet, buildPlannerContext, type PlannerContextData } from './context'
import { buildPlannerMessages } from './prompt'
import { scoreDesign, type QualityScore } from './quality'

/**
 * GENA AI — Fase 2: el planner.
 *
 * Recibe un pedido en lenguaje natural, lo combina con el contexto
 * (preset + assets reales + catálogos cerrados), le pide propuestas al
 * proveedor, las valida con el Zod de `layout.ts` y las compila con
 * `compileDesign`. Devuelve documentos listos para previsualizar o
 * aplicar; **no ejecuta ningún cambio en el editor**.
 */

export type Proposal = {
  spec: DesignSpec
  doc: DesignDocument
  warnings: string[]
  /** Puntaje visual determinista (Etapa 3); las propuestas van ordenadas por él. */
  score: QualityScore
}

export type PlanResult =
  | { ok: true; proposals: Proposal[]; attempts: number }
  | { ok: false; errors: string[] }

export type PlanOptions = {
  provider: AiProvider
  /** Contexto ya armado; si falta, se construye desde el pedido. */
  context?: PlannerContextData
  /** Constructor de contexto inyectable (tests). Por defecto: packs reales. */
  loadContext?: () => Promise<PlannerContextData>
  maxProposals?: number
  temperature?: number
  maxTokens?: number
  timeoutMs?: number
  /** Intentos totales (1 = sin reintento). Por defecto 2. */
  maxAttempts?: number
  /** Aviso de estado para la UI (sin texto del modelo). */
  onStatus?: (status: string) => void
  /** Medición de imágenes / lectura de SVG para compilar (tests, caché). */
  compileCtx?: Pick<CompileContext, 'measureImage' | 'fetchText' | 'baseUrl'>
}

const proposalsSchema = z.object({
  proposals: z.array(z.unknown()).min(1).max(3),
})

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export async function planDesigns(
  promptText: string,
  options: PlanOptions,
): Promise<PlanResult> {
  const prompt = promptText.trim()
  if (!prompt) return { ok: false, errors: ['El pedido está vacío'] }

  const maxProposals = Math.min(3, Math.max(1, options.maxProposals ?? 3))
  const maxAttempts = Math.min(3, Math.max(1, options.maxAttempts ?? 2))

  const context =
    options.context ??
    (options.loadContext
      ? await options.loadContext()
      : await buildPlannerContext({ query: prompt }))
  const allowedAssets = allowedAssetSet(context)

  let lastError: string | undefined
  const collected: string[] = []

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    options.onStatus?.(
      attempt > 1 ? 'Reintentando con la corrección…' : 'Consultando a la IA…',
    )
    let raw: unknown
    try {
      raw = await options.provider.plan({
        messages: buildPlannerMessages(prompt, context, lastError, maxProposals),
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 4096,
        timeoutMs: options.timeoutMs,
      })
    } catch (error) {
      const message =
        error instanceof AiProviderError
          ? `Proveedor (${error.code ?? 'error'}): ${error.message}`
          : `Proveedor: ${errorText(error)}`
      collected.push(message)
      lastError = message
      continue
    }

    const shape = proposalsSchema.safeParse(raw)
    if (!shape.success) {
      const message = `La respuesta no tiene la forma esperada { proposals: [...] }`
      collected.push(message)
      lastError = message
      continue
    }

    options.onStatus?.('Armando las propuestas…')
    const proposals: Proposal[] = []
    const attemptErrors: string[] = []
    const candidates = shape.data.proposals.slice(0, maxProposals)
    for (let i = 0; i < candidates.length; i++) {
      const compiled = await compileDesign(candidates[i], {
        ...options.compileCtx,
        allowedAssets,
      })
      if (compiled.ok) {
        const score = scoreDesign(compiled.doc)
        proposals.push({
          spec: candidates[i] as DesignSpec,
          doc: compiled.doc,
          warnings: [...new Set([...compiled.warnings, ...score.warnings])],
          score,
        })
      } else {
        attemptErrors.push(`Propuesta ${i + 1}: ${compiled.errors.join('; ')}`)
      }
    }

    if (proposals.length > 0) {
      // Etapa 3: de mayor a menor calidad visual (orden estable: ante
      // empate se conserva el orden de los arquetipos del modelo).
      proposals.sort((a, b) => b.score.total - a.score.total)
      return { ok: true, proposals, attempts: attempt }
    }

    lastError = attemptErrors.join(' | ') || 'Ninguna propuesta compiló'
    collected.push(lastError)
  }

  return { ok: false, errors: collected }
}
