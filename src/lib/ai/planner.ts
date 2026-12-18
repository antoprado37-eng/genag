import { z } from 'zod'
import type { DesignDocument } from '../document/schema'
import { compileDesign, type CompileContext, type DesignSpec } from './layout'
import type { AiProvider } from './provider'
import { AiProviderError } from './provider'
import { allowedAssetSet, buildPlannerContext, type PlannerContextData } from './context'
import { buildPlannerMessages, buildRevisionMessages } from './prompt'
import {
  proposalSignature,
  scoreDesign,
  type QualityScore,
} from './quality'
import type { AssetBox } from './layout'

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
  compileCtx?: Pick<
    CompileContext,
    'measureImage' | 'fetchText' | 'baseUrl' | 'measureText' | 'assetBoxes'
  >
}

const proposalsSchema = z.object({
  proposals: z.array(z.unknown()).min(1).max(3),
})

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

const espera = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function httpStatusOf(message: string): number | undefined {
  const match = message.match(/HTTP (\d{3})/)
  return match ? Number(match[1]) : undefined
}

/** Errores del proveedor que suelen resolverse solos en segundos (saturación, límite, red). */
function esErrorTransitorio(message: string): boolean {
  const status = httpStatusOf(message)
  return (
    status === 429 ||
    status === 503 ||
    (status !== undefined && status >= 500) ||
    /timeout|agotado|fetch failed|network/i.test(message)
  )
}

/** Mensaje corto en español para los errores más comunes del proveedor. */
function mensajeAmableProvider(message: string): string {
  const status = httpStatusOf(message)
  if (status === 503) {
    return 'El modelo de IA está con mucha demanda ahora mismo (error 503). Esperá un minuto y probá de nuevo.'
  }
  if (status === 429) {
    return 'El servicio de IA llegó a su límite por ahora (error 429). Esperá un rato y probá de nuevo.'
  }
  if (status === 401 || status === 403) {
    return 'Tu clave de IA no fue aceptada. Revisala en Proveedor.'
  }
  return message
}

/** Etapa 6A: mapas de bbox/color promedio desde los assets del contexto. */
function mapsFromContext(context: PlannerContextData) {
  const boxes = new Map<string, AssetBox>()
  const colors = new Map<string, readonly [number, number, number]>()
  for (const asset of context.assets) {
    if (asset.bbox) boxes.set(asset.url, asset.bbox)
    if (asset.avg) colors.set(asset.url, asset.avg)
  }
  return { boxes, colors }
}

/** Assets que una spec base ya usa (para que la revisión pueda conservarlos). */
function collectSpecAssets(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    value.forEach((entry) => collectSpecAssets(entry, out))
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      if (
        (key === 'asset' || key === 'mask' || key === 'fillImage') &&
        typeof entry === 'string'
      ) {
        out.add(entry)
      } else {
        collectSpecAssets(entry, out)
      }
    }
  }
  return out
}

const REVISION_TOTAL_THRESHOLD = 70

function needsRevision(score: QualityScore): boolean {
  return (
    score.total < REVISION_TOTAL_THRESHOLD ||
    score.breakdown.contraste < 20 ||
    score.breakdown.protagonismo < 25
  )
}

function qualityFeedback(score: QualityScore): string {
  const low = (
    Object.entries(score.breakdown) as Array<[string, number]>
  )
    .filter(([, value]) => value < 55)
    .map(([key, value]) => `${key} ${value}/100`)
    .join(', ')
  return [
    `puntaje ${score.total}/100`,
    low ? `criterios flojos: ${low}` : '',
    ...score.warnings,
  ]
    .filter(Boolean)
    .join('; ')
}

type PoolEntry = { proposal: Proposal; attempt: number }

/** Top N por puntaje prefiriendo firmas distintas; rellena con duplicadas si no hay más. */
function selectTopProposals(pool: PoolEntry[], max: number): PoolEntry[] {
  const sorted = [...pool].sort((a, b) => b.proposal.score.total - a.proposal.score.total)
  const picked: PoolEntry[] = []
  const signatures = new Set<string>()
  for (const entry of sorted) {
    if (picked.length >= max) break
    const signature = proposalSignature(entry.proposal.doc)
    if (signatures.has(signature)) continue
    signatures.add(signature)
    picked.push(entry)
  }
  for (const entry of sorted) {
    if (picked.length >= max) break
    if (!picked.includes(entry)) picked.push(entry)
  }
  return picked
}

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
  const { boxes, colors } = mapsFromContext(context)

  let lastError: string | undefined
  const collected: string[] = []
  // Etapa 5B: se conservan las propuestas de TODOS los intentos; al
  // final se elige el top por puntaje diverso. Un segundo intento que
  // falla ya no pierde lo que el primero logró.
  const pool: PoolEntry[] = []

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // Saturación/límite/red del proveedor: reintentar al instante vuelve
    // a dar el mismo error (el 503 de Gemini). Esperar unos segundos.
    if (attempt > 1 && lastError && esErrorTransitorio(lastError)) {
      options.onStatus?.('El servicio de IA está ocupado, reintentando…')
      await espera(attempt === 2 ? 1500 : 4000)
    }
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
      collected.push(mensajeAmableProvider(message))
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
    const attemptProposals: Proposal[] = []
    const attemptErrors: string[] = []
    const candidates = shape.data.proposals.slice(0, maxProposals)
    for (let i = 0; i < candidates.length; i++) {
      const compiled = await compileDesign(candidates[i], {
        ...options.compileCtx,
        allowedAssets,
        assetBoxes: options.compileCtx?.assetBoxes ?? boxes,
      })
      if (compiled.ok) {
        const score = scoreDesign(compiled.doc, colors)
        attemptProposals.push({
          spec: candidates[i] as DesignSpec,
          doc: compiled.doc,
          warnings: [...new Set([...compiled.warnings, ...score.warnings])],
          score,
        })
      } else {
        attemptErrors.push(`Propuesta ${i + 1}: ${compiled.errors.join('; ')}`)
      }
    }

    if (attemptProposals.length > 0) {
      for (const proposal of attemptProposals) pool.push({ proposal, attempt })
      const best = [...attemptProposals].sort((a, b) => b.score.total - a.score.total)[0]!
      if (needsRevision(best.score) && attempt < maxAttempts) {
        lastError = `Revisión de calidad: ${qualityFeedback(best.score)}`
        continue
      }
      break
    }

    lastError = attemptErrors.join(' | ') || 'Ninguna propuesta compiló'
    collected.push(lastError)
  }

  if (pool.length === 0) return { ok: false, errors: [...new Set(collected)] }
  const selected = selectTopProposals(pool, maxProposals)
  return {
    ok: true,
    proposals: selected.map((entry) => entry.proposal),
    attempts: selected[0]?.attempt ?? 1,
  }
}

export type ReviseOptions = {
  provider: AiProvider
  context?: PlannerContextData
  loadContext?: () => Promise<PlannerContextData>
  maxTokens?: number
  timeoutMs?: number
  compileCtx?: Pick<
    CompileContext,
    'measureImage' | 'fetchText' | 'baseUrl' | 'measureText' | 'assetBoxes'
  >
}

/**
 * Etapa 6B: revisa UNA propuesta con una instrucción del usuario
 * ("título más grande", "fondo más oscuro"). Devuelve la propuesta
 * revisada compilada y puntuada; quien llama decide si reemplaza a
 * la original. La whitelist suma los assets que la spec base ya usaba,
 * para que la revisión pueda conservarlos aunque el contexto nuevo
 * no los haya traído.
 */
export async function reviseProposal(
  base: Proposal,
  instruction: string,
  options: ReviseOptions,
): Promise<PlanResult> {
  const text = instruction.trim()
  if (!text) return { ok: false, errors: ['La instrucción está vacía'] }
  const context =
    options.context ??
    (options.loadContext
      ? await options.loadContext()
      : await buildPlannerContext({ query: `${base.doc.name} ${text}` }))
  const { boxes, colors } = mapsFromContext(context)
  const allowedAssets = new Set([
    ...allowedAssetSet(context),
    ...collectSpecAssets(base.spec),
  ])

  let raw: unknown
  try {
    raw = await options.provider.plan({
      messages: buildRevisionMessages(
        { spec: base.spec, score: base.score },
        text,
        context.assets,
        context.recipe?.prompt,
      ),
      temperature: 0.5,
      maxTokens: options.maxTokens ?? 4096,
      timeoutMs: options.timeoutMs,
    })
  } catch (error) {
    const message =
      error instanceof AiProviderError
        ? `Proveedor (${error.code ?? 'error'}): ${error.message}`
        : `Proveedor: ${errorText(error)}`
    return { ok: false, errors: [mensajeAmableProvider(message)] }
  }

  const shape = proposalsSchema.safeParse(raw)
  if (!shape.success || !shape.data.proposals[0]) {
    return { ok: false, errors: ['La respuesta no tiene la forma esperada { proposals: [...] }'] }
  }
  const candidate = shape.data.proposals[0]
  const compiled = await compileDesign(candidate, {
    ...options.compileCtx,
    allowedAssets,
    assetBoxes: options.compileCtx?.assetBoxes ?? boxes,
  })
  if (!compiled.ok) return { ok: false, errors: compiled.errors }
  const score = scoreDesign(compiled.doc, colors)
  return {
    ok: true,
    attempts: 1,
    proposals: [
      {
        spec: candidate as DesignSpec,
        doc: compiled.doc,
        warnings: [...new Set([...compiled.warnings, ...score.warnings])],
        score,
      },
    ],
  }
}
