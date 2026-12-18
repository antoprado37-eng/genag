import { useEffect, useRef, useState } from 'react'
import { Loader2, Send, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react'
import { cloneNode, createId } from '../../lib/document/factory'
import type { DesignDocument } from '../../lib/document/schema'
import type { Command } from '../../lib/editor/commands'
import { useEditorStore } from '../../lib/editor/store'
import { ByokProvider, OllamaProvider, ServerProvider } from '../../lib/ai/providers'
import { planDesigns, reviseProposal, type Proposal } from '../../lib/ai/planner'
import { renderDesignPreview } from '../../lib/ai/preview'
import { qualityLabel, type QualityScore } from '../../lib/ai/quality'
import { buildPlannerContext, tokenizeQuery } from '../../lib/ai/context'
import { matchRecipe } from '../../lib/ai/recipes'
import { TEMPLATES, type TemplateCategory } from '../../lib/templates'

/**
 * GENAG IA — panel de chat del editor (Fase 3).
 *
 * Genera propuestas con el planner (Fase 2), las muestra con vista
 * previa real renderizada fuera del lienzo visible y, al aplicar,
 * inserta las páginas como nuevas después de la actual (un solo
 * Ctrl+Z gracias al comando `batch`). Nunca toca el documento actual
 * salvo esa inserción confirmada por el usuario.
 *
 * La configuración del proveedor (incluida la clave BYOK) vive solo en
 * este dispositivo (`localStorage`); nunca entra al documento ni al repo.
 */

const CONFIG_KEY = 'genag-ai-config'

type AiConfig = {
  kind: 'ollama' | 'byok' | 'server'
  ollamaBase: string
  ollamaModel: string
  byokBase: string
  byokModel: string
  apiKey: string
  /** Etapa 7: base del servidor propio (vacía = este mismo sitio). */
  serverBase: string
}

const DEFAULT_CONFIG: AiConfig = {
  kind: 'ollama',
  ollamaBase: 'http://localhost:11434/v1',
  ollamaModel: 'qwen2.5:7b',
  byokBase: 'https://api.groq.com/openai/v1',
  byokModel: 'openai/gpt-oss-120b',
  apiKey: '',
  serverBase: '',
}

/** Etapa 7: categorías de plantilla para el respaldo sin IA. */
const RECIPE_CATEGORIES: Record<string, TemplateCategory[]> = {
  'flyer-evento': ['Flyers', 'Eventos', 'Promos'],
  'tarjeta-personal': ['Tarjetas personales', 'Tarjetas'],
  invitacion: ['Invitaciones', 'Eventos'],
  'menu-lista': ['Menús', 'Listas de precios', 'Gastronomía'],
  logo: ['Logotipos'],
  catalogo: ['Catálogos', 'Listas de precios'],
  cv: ['Currículums'],
  'infografia-pasos': ['Infografías', 'Presentaciones'],
  portada: ['YouTube', 'Portadas', 'Promos'],
}

const BYOK_PRESETS: Array<{ label: string; baseUrl: string; model: string }> = [
  { label: 'Groq (gratis)', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
  { label: 'Gemini (gratis)', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite' },
  { label: 'OpenRouter (modelos :free)', baseUrl: 'https://openrouter.ai/api/v1', model: '' },
  { label: 'Otro servicio (manual)', baseUrl: '', model: '' },
]

function loadConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (!raw) return DEFAULT_CONFIG
    const parsed = JSON.parse(raw) as Partial<AiConfig>
    const merged = { ...DEFAULT_CONFIG, ...parsed }
    // El modelo gemini-2.5-flash dejó de existir para cuentas nuevas.
    if (merged.byokModel === 'gemini-2.5-flash') merged.byokModel = 'gemini-3.5-flash-lite'
    return merged
  } catch {
    return DEFAULT_CONFIG
  }
}

type ChatMessage = { role: 'user' | 'assistant' | 'error'; text: string }

type ProposalCard = {
  doc: DesignDocument
  /** Spec que generó el doc: se conserva para poder pedir ajustes (Etapa 6B). */
  spec?: Proposal['spec']
  /** Puntaje visual 0..100 (Etapa 3); las tarjetas van ordenadas por él. */
  score?: number
  scoreBreakdown?: QualityScore['breakdown']
  warnings?: string[]
  promptText?: string
  preview?: string
  previewError?: string
  applied?: boolean
}

export default function AiPanel({ onClose }: { onClose: () => void }) {
  const [config, setConfig] = useState<AiConfig>(loadConfig)
  const [showConfig, setShowConfig] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState('')
  const [testStatus, setTestStatus] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hola, soy GENAG IA. Pedime un diseño: un flyer, una tarjeta, un menú, un logo… y te armo 3 propuestas para elegir.',
    },
  ])
  const [proposals, setProposals] = useState<ProposalCard[]>([])
  const [adjustingIndex, setAdjustingIndex] = useState<number | null>(null)
  const promptRef = useRef<HTMLTextAreaElement | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
    } catch {
      // Sin almacenamiento: la config vive solo en esta sesión.
    }
  }, [config])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, proposals, sending])

  function pushMessage(message: ChatMessage) {
    setMessages((current) => [...current, message])
  }

  function makeProvider() {
    return config.kind === 'ollama'
      ? new OllamaProvider({ baseUrl: config.ollamaBase, model: config.ollamaModel })
      : config.kind === 'server'
        ? new ServerProvider({ baseUrl: config.serverBase })
        : new ByokProvider({
            baseUrl: config.byokBase,
            model: config.byokModel,
            apiKey: config.apiKey,
          })
  }

  async function enviar() {
    const text = prompt.trim()
    if (!text || sending) return
    setPrompt('')
    setSending(true)
    setShowConfig(false)
    pushMessage({ role: 'user', text })

    // Etapa 6B: si hay una tarjeta en modo ajuste, se revisa esa propuesta.
    if (adjustingIndex !== null) {
      const target = adjustingIndex
      setAdjustingIndex(null)
      const card = proposals[target]
      setStatus('Revisando la propuesta…')
      try {
        if (!card?.spec) {
          pushMessage({
            role: 'error',
            text: 'No pude ajustar esa propuesta porque faltan sus datos. Pedila de nuevo.',
          })
          return
        }
        const base: Proposal = {
          spec: card.spec,
          doc: card.doc,
          warnings: card.warnings ?? [],
          score: {
            total: card.score ?? 0,
            breakdown: card.scoreBreakdown ?? {
              protagonismo: 0, jerarquia: 0, cobertura: 0, contraste: 0, composicion: 0,
            },
            warnings: card.warnings ?? [],
          },
        }
        const context = await buildPlannerContext({
          query: `${card.promptText ?? card.doc.name} ${text}`,
        })
        const result = await reviseProposal(base, text, {
          provider: makeProvider(),
          context,
        })
        if (!result.ok || !result.proposals[0]) {
          pushMessage({
            role: 'error',
            text: `No pude ajustar el diseño: ${result.ok ? 'la revisión no devolvió propuestas' : result.errors.join(' ')}`,
          })
          return
        }
        const revised = result.proposals[0]
        if (revised.score.total < base.score.total) {
          pushMessage({
            role: 'assistant',
            text: `El ajuste quedó con menor puntaje (${revised.score.total} contra ${base.score.total}) y dejé la propuesta original.`,
          })
          return
        }
        setProposals((current) =>
          current.map((entry, j) =>
            j === target
              ? {
                  ...entry,
                  doc: revised.doc,
                  spec: revised.spec,
                  score: revised.score.total,
                  scoreBreakdown: revised.score.breakdown,
                  warnings: revised.warnings,
                  preview: undefined,
                  previewError: undefined,
                  applied: false,
                }
              : entry,
          ),
        )
        pushMessage({
          role: 'assistant',
          text: `Propuesta ajustada (puntaje ${revised.score.total}). Revisá la vista previa y tocá Aplicar si te gusta.`,
        })
        setStatus('Armando la vista previa…')
        try {
          const preview = await renderDesignPreview(revised.doc)
          setProposals((current) =>
            current.map((entry, j) => (j === target ? { ...entry, preview } : entry)),
          )
        } catch {
          setProposals((current) =>
            current.map((entry, j) =>
              j === target ? { ...entry, previewError: 'No se pudo cargar la vista previa' } : entry,
            ),
          )
        }
      } catch (error) {
        pushMessage({
          role: 'error',
          text: `No pude ajustar el diseño: ${error instanceof Error ? error.message : String(error)}`,
        })
      } finally {
        setSending(false)
        setStatus('')
      }
      return
    }

    setStatus('Armando el contexto…')
    setProposals([])
    try {
      const result = await planDesigns(text, { provider: makeProvider(), onStatus: setStatus })
      if (!result.ok) {
        // Etapa 7: nunca un error seco para la gente. Si la IA no
        // respondió, se deja una plantilla parecida lista para editar.
        const respaldo = await aplicarPlantillaParecida(text)
        if (!respaldo) {
          pushMessage({
            role: 'error',
            text: `No pude generar el diseño: ${result.errors.join(' ')}`,
          })
        }
        return
      }

      pushMessage({
        role: 'assistant',
        text: `Te armé ${result.proposals.length} propuesta/s, ordenadas de mejor a peor según su calidad visual. Tocá Aplicar en la que te guste — se suma como página nueva sin tocar la actual.`,
      })
      setProposals(
        result.proposals.map((proposal) => ({
          doc: proposal.doc,
          spec: proposal.spec,
          score: proposal.score.total,
          scoreBreakdown: proposal.score.breakdown,
          warnings: proposal.warnings,
          promptText: text,
        })),
      )

      for (let i = 0; i < result.proposals.length; i++) {
        setStatus('Armando las vistas previas…')
        try {
          const preview = await renderDesignPreview(result.proposals[i]!.doc)
          setProposals((current) =>
            current.map((card, j) => (j === i ? { ...card, preview } : card)),
          )
        } catch {
          setProposals((current) =>
            current.map((card, j) =>
              j === i ? { ...card, previewError: 'No se pudo cargar la vista previa' } : card,
            ),
          )
        }
      }
    } catch (error) {
      pushMessage({
        role: 'error',
        text: `No pude generar el diseño: ${error instanceof Error ? error.message : String(error)}`,
      })
    } finally {
      setSending(false)
      setStatus('')
    }
  }

  /** Etapa 7: respaldo sin IA — plantilla más parecida como página nueva (un Ctrl+Z). */
  async function aplicarPlantillaParecida(promptText: string): Promise<boolean> {
    const terms = tokenizeQuery(promptText)
    const recipe = matchRecipe(promptText)
    const categories = recipe ? (RECIPE_CATEGORIES[recipe.id] ?? []) : []
    const scored = TEMPLATES.map((template) => {
      let score = 0
      const name = template.name.toLowerCase()
      const category = template.category.toLowerCase()
      const description = template.description.toLowerCase()
      for (const term of terms) {
        if (name.includes(term)) score += 3
        if (category.includes(term)) score += 2
        if (description.includes(term)) score += 1
      }
      if (categories.includes(template.category)) score += 5
      return { template, score }
    })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)

    for (const { template } of scored.slice(0, 3)) {
      try {
        const templateDoc = await template.build()
        const state = useEditorStore.getState()
        if (state.doc.pages.length + templateDoc.pages.length > 20) continue
        const insertAt = Math.min(state.activePageIndex + 1, state.doc.pages.length)
        const commands: Command[] = templateDoc.pages.map((page, i) => ({
          type: 'addPage',
          page: {
            ...page,
            id: createId('p'),
            nodes: page.nodes.map((node) => cloneNode(node, 0)),
          },
          index: insertAt + i,
        }))
        state.run({ type: 'batch', commands })
        state.setActivePage(insertAt)
        pushMessage({
          role: 'assistant',
          text: `La IA no respondió ahora, así que te dejé la plantilla "${template.name}" como página nueva para arrancar. Se edita igual que cualquier diseño.`,
        })
        return true
      } catch {
        continue
      }
    }
    return false
  }

  function aplicar(index: number) {
    const proposal = proposals[index]
    if (!proposal || proposal.applied) return
    const state = useEditorStore.getState()
    if (state.doc.pages.length + proposal.doc.pages.length > 20) {
      pushMessage({
        role: 'error',
        text: 'Este documento ya llegó a 20 páginas y no puedo sumar más. Borrá alguna página y probá de nuevo.',
      })
      return
    }
    const insertAt = Math.min(state.activePageIndex + 1, state.doc.pages.length)
    const commands: Command[] = proposal.doc.pages.map((page, i) => ({
      type: 'addPage',
      page: {
        ...page,
        id: createId('p'),
        nodes: page.nodes.map((node) => cloneNode(node, 0)),
      },
      index: insertAt + i,
    }))
    state.run({ type: 'batch', commands })
    state.setActivePage(insertAt)
    setProposals((current) =>
      current.map((card, j) => (j === index ? { ...card, applied: true } : card)),
    )
    pushMessage({
      role: 'assistant',
      text: 'Propuesta aplicada como página nueva. Tus páginas anteriores quedaron igual; Ctrl+Z deshace todo junto.',
    })
  }

  function descartar(index: number) {
    setAdjustingIndex(null)
    setProposals((current) => current.filter((_, j) => j !== index))
  }

  function borrarClave() {
    setConfig((current) => ({ ...current, apiKey: '' }))
    setTestStatus('')
  }

  async function probarConexion() {
    setTestStatus('Probando…')
    try {
      await makeProvider().plan({
        messages: [{ role: 'user', content: 'Respondé SOLO con este JSON: {"ok":true}' }],
        temperature: 0,
        maxTokens: 50,
        timeoutMs: 20_000,
      })
      setTestStatus('Conexión OK ✓ — ya podés pedirle diseños a GENAG IA.')
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error)
      setTestStatus(
        raw.includes('HTTP 503')
          ? 'El modelo de IA está con mucha demanda ahora mismo (error 503). Esperá un minuto y probá de nuevo.'
          : raw.includes('HTTP 429')
            ? 'El servicio de IA llegó a su límite por ahora (error 429). Esperá un rato y probá de nuevo.'
            : `No conectó: ${raw}`,
      )
    }
  }

  return (
    <aside
      aria-label="GENAG IA"
      className="fixed bottom-0 right-0 top-[calc(3.5rem+env(safe-area-inset-top))] z-40 flex w-[min(400px,94vw)] flex-col border-l border-line bg-surface shadow-2xl"
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Sparkles size={16} className="text-accent" />
        <span className="text-sm font-semibold text-violet-950">GENAG IA</span>
        <button
          type="button"
          onClick={() => setShowConfig((open) => !open)}
          aria-pressed={showConfig}
          title="Proveedor de IA"
          className={`ml-auto flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs transition ${
            showConfig
              ? 'bg-accent/20 text-violet-950'
              : 'text-violet-900 hover:bg-surface-2'
          }`}
        >
          <SlidersHorizontal size={14} /> Proveedor
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar GENAG IA"
          className="flex h-8 w-8 items-center justify-center rounded-full text-violet-900 transition hover:bg-surface-2"
        >
          <X size={16} />
        </button>
      </div>

      {showConfig && (
        <div className="max-h-[55%] shrink-0 space-y-3 overflow-y-auto border-b border-line bg-surface-2/60 px-4 py-3">
          <label className="block text-xs font-medium text-violet-900">
            Conectar con
            <select
              value={config.kind}
              onChange={(event) =>
                setConfig((current) => ({
                  ...current,
                  kind: event.target.value as AiConfig['kind'],
                }))
              }
              className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm text-violet-950 focus:border-accent focus:outline-none"
            >
              <option value="ollama">IA local en esta PC (Ollama, gratis)</option>
              <option value="server">GENAG IA (servidor propio, sin clave tuya)</option>
              <option value="byok">Mi clave de un servicio gratuito (Groq, Gemini…)</option>
            </select>
          </label>

          {config.kind === 'ollama' ? (
            <>
              <label className="block text-xs font-medium text-violet-900">
                Dirección de Ollama
                <input
                  value={config.ollamaBase}
                  onChange={(event) =>
                    setConfig((current) => ({ ...current, ollamaBase: event.target.value }))
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm text-violet-950 focus:border-accent focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-violet-900">
                Modelo
                <input
                  value={config.ollamaModel}
                  onChange={(event) =>
                    setConfig((current) => ({ ...current, ollamaModel: event.target.value }))
                  }
                  placeholder="qwen2.5:7b"
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm text-violet-950 focus:border-accent focus:outline-none"
                />
              </label>
              <p className="text-[11px] leading-relaxed text-[#7d6b91]">
                En tu PC: instalá Ollama, bajá el modelo (`ollama pull qwen2.5:7b`) y abrilo con
                `OLLAMA_ORIGINS=*` para que esta página pueda hablarle.
              </p>
            </>
          ) : config.kind === 'server' ? (
            <>
              <label className="block text-xs font-medium text-violet-900">
                Dirección del servidor (opcional)
                <input
                  value={config.serverBase}
                  onChange={(event) =>
                    setConfig((current) => ({ ...current, serverBase: event.target.value }))
                  }
                  placeholder="Vacío = este mismo sitio"
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm text-violet-950 focus:border-accent focus:outline-none"
                />
              </label>
              <p className="text-[11px] leading-relaxed text-[#7d6b91]">
                Sin clave en tu navegador: el servidor (Cloudflare Worker) pone los
                modelos en cadena y reintenta solo si uno está saturado. Si el sitio
                todavía no tiene servidor, usá tu clave gratis.
              </p>
            </>
          ) : (
            <>
              <label className="block text-xs font-medium text-violet-900">
                Servicio
                <select
                  value={
                    BYOK_PRESETS.findIndex(
                      (preset) => preset.baseUrl === config.byokBase && preset.model === config.byokModel,
                    ) >= 0
                      ? BYOK_PRESETS.findIndex(
                          (preset) =>
                            preset.baseUrl === config.byokBase && preset.model === config.byokModel,
                        )
                      : BYOK_PRESETS.length - 1
                  }
                  onChange={(event) => {
                    const preset = BYOK_PRESETS[Number(event.target.value)]
                    if (preset) {
                      setConfig((current) => ({
                        ...current,
                        byokBase: preset.baseUrl,
                        byokModel: preset.model,
                      }))
                    }
                  }}
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm text-violet-950 focus:border-accent focus:outline-none"
                >
                  {BYOK_PRESETS.map((preset, index) => (
                    <option key={preset.label} value={index}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-violet-900">
                Dirección (base URL)
                <input
                  value={config.byokBase}
                  onChange={(event) =>
                    setConfig((current) => ({ ...current, byokBase: event.target.value }))
                  }
                  placeholder="https://api.groq.com/openai/v1"
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm text-violet-950 focus:border-accent focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-violet-900">
                Modelo
                <input
                  value={config.byokModel}
                  onChange={(event) =>
                    setConfig((current) => ({ ...current, byokModel: event.target.value }))
                  }
                  placeholder="openai/gpt-oss-120b"
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm text-violet-950 focus:border-accent focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-violet-900">
                Tu clave
                <input
                  type="password"
                  value={config.apiKey}
                  onChange={(event) =>
                    setConfig((current) => ({ ...current, apiKey: event.target.value }))
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      event.currentTarget.blur()
                      setTestStatus(
                        event.currentTarget.value
                          ? 'Clave guardada en este dispositivo ✓'
                          : '',
                      )
                    }
                  }}
                  placeholder="Pegá tu clave gratuita"
                  autoComplete="off"
                  className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm text-violet-950 focus:border-accent focus:outline-none"
                />
                {config.apiKey && (
                  <span className="mt-1 block text-[11px] text-emerald-600">
                    ✓ Clave guardada en este dispositivo
                  </span>
                )}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={borrarClave}
                  disabled={!config.apiKey}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 size={13} /> Borrar clave
                </button>
                <span className="text-[11px] leading-relaxed text-[#7d6b91]">
                  Queda solo en este dispositivo; nunca entra a tus diseños.
                </span>
              </div>
            </>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void probarConexion()}
              disabled={testStatus === 'Probando…'}
              className="flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-r from-accent to-accent-2 px-3 text-xs font-medium text-white shadow-lg shadow-accent/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Probar conexión
            </button>
            {testStatus && (
              <span
                className={`text-[11px] leading-relaxed ${
                  testStatus.startsWith('No conectó') ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {testStatus}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.map((message, index) => (
          <div
            key={index}
            className={
              message.role === 'user'
                ? 'ml-auto w-fit max-w-[90%] whitespace-pre-wrap rounded-2xl bg-gradient-to-r from-accent to-accent-2 px-3 py-2 text-sm text-white shadow-lg shadow-accent/20'
                : message.role === 'error'
                  ? 'w-fit max-w-[95%] whitespace-pre-wrap rounded-2xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200'
                  : 'w-fit max-w-[95%] whitespace-pre-wrap rounded-2xl bg-surface-2 px-3 py-2 text-sm text-violet-950'
            }
          >
            {message.text}
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-sm text-violet-900/70">
            <Loader2 size={15} className="animate-spin" />
            {status || 'Pensando…'}
          </div>
        )}

        {proposals.map((proposal, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm"
          >
            <div className="flex aspect-[4/3] items-center justify-center bg-surface-2">
              {proposal.preview ? (
                <img
                  src={proposal.preview}
                  alt={`Vista previa de ${proposal.doc.name}`}
                  className="h-full w-full object-contain"
                />
              ) : proposal.previewError ? (
                <span className="px-4 text-center text-xs text-rose-500">
                  {proposal.previewError}
                </span>
              ) : (
                <span className="flex items-center gap-2 text-xs text-violet-900/60">
                  <Loader2 size={14} className="animate-spin" /> Armando vista previa…
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-violet-950">
                  {proposal.doc.name}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#7d6b91]">
                  <span>
                    {proposal.doc.pages.length}{' '}
                    {proposal.doc.pages.length === 1 ? 'página' : 'páginas'}
                    {proposal.doc.pages.length > 1 ? ' · vista previa: la primera' : ''}
                  </span>
                  {proposal.score !== undefined && (
                    <span
                      className={
                        qualityLabel(proposal.score) === 'Alta'
                          ? 'rounded-full bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-700'
                          : qualityLabel(proposal.score) === 'Media'
                            ? 'rounded-full bg-amber-100 px-1.5 py-0.5 font-medium text-amber-700'
                            : 'rounded-full bg-rose-100 px-1.5 py-0.5 font-medium text-rose-600'
                      }
                    >
                      {proposal.score} · {qualityLabel(proposal.score)}
                    </span>
                  )}
                </div>
              </div>
              {proposal.applied ? (
                <span className="rounded-full bg-emerald-100 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
                  Aplicada ✓
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => aplicar(index)}
                    className="rounded-full bg-gradient-to-r from-accent to-accent-2 px-3 py-1.5 text-xs font-medium text-white shadow-lg shadow-accent/25 transition hover:opacity-95"
                  >
                    Aplicar
                  </button>
                  <button
                    type="button"
                    onClick={() => descartar(index)}
                    className="rounded-full border border-line px-2.5 py-1.5 text-xs text-violet-900 transition hover:bg-surface-2"
                  >
                    Descartar
                  </button>
                  {proposal.spec && (
                    <button
                      type="button"
                      onClick={() => {
                        setAdjustingIndex(index)
                        promptRef.current?.focus()
                      }}
                      aria-pressed={adjustingIndex === index}
                      className={`rounded-full border px-2.5 py-1.5 text-xs transition ${
                        adjustingIndex === index
                          ? 'border-accent bg-accent/15 text-violet-950'
                          : 'border-line text-violet-900 hover:bg-surface-2'
                      }`}
                    >
                      Ajustar
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-line p-3">
        <div className="flex items-end gap-2">
          <textarea
            ref={promptRef}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void enviar()
              }
            }}
            rows={2}
            placeholder={
              adjustingIndex !== null
                ? '¿Qué cambio querés en esta propuesta? ej.: título más grande, fondo más oscuro'
                : 'Pedime un diseño… ej.: un flyer gamer para un torneo de fútbol'
            }
            aria-label="Pedido para GENAG IA"
            className="min-h-10 flex-1 resize-none rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-violet-950 placeholder:text-[#9b8ab0] focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            disabled={sending || !prompt.trim()}
            onClick={() => void enviar()}
            aria-label="Enviar pedido"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-accent to-accent-2 text-white shadow-lg shadow-accent/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-[#9b8ab0]">
          Las propuestas se agregan como páginas nuevas; tu diseño actual no se toca.
        </p>
      </div>
    </aside>
  )
}
