import { useEffect, useRef, useState } from 'react'
import { Loader2, SlidersHorizontal, X } from 'lucide-react'
import { createDocument } from '../../lib/document/factory'
import { safeParseDocument } from '../../lib/document/schema'
import type { CanvasEngine } from '../../lib/editor/engine'
import { useEditorStore } from '../../lib/editor/store'
import type { Preset } from '../../lib/formats'
import { clearCurrent, loadCurrent, saveCurrent } from '../../lib/storage/local'
import CanvasStage from './CanvasStage'
import InsertPanel from './InsertPanel'
import PropertiesPanel from './PropertiesPanel'
import ToolRail, { type Tool } from './ToolRail'
import TopBar from './TopBar'

type Props = {
  preset: Preset
  onExit: () => void
}

const NUDGE = { step: 1, big: 10 }

export default function Editor({ preset, onExit }: Props) {
  const engineRef = useRef<CanvasEngine | null>(null)
  const [tool, setTool] = useState<Tool>('texto')
  const [ready, setReady] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)

  const init = useEditorStore((state) => state.init)
  const doc = useEditorStore((state) => state.doc)
  const selection = useEditorStore((state) => state.selection)
  const setSaveState = useEditorStore((state) => state.setSaveState)

  // Restaura el diseño guardado si coincide con el tamaño elegido.
  useEffect(() => {
    let cancelled = false

    async function boot() {
      try {
        const saved = await loadCurrent().catch(() => null)
        if (cancelled) return

        const parsed = saved ? safeParseDocument(saved) : null
        // 'vacio' es el documento provisorio del store: no se restaura.
        const restored = parsed?.ok && parsed.document.id !== 'vacio' ? parsed.document : null
        const page = restored?.pages[0]
        const matches = page && page.width === preset.width && page.height === preset.height

        init(matches && restored ? restored : createDocument(preset.label, preset))
      } catch {
        // Si falla leer el guardado o crear el documento, arrancamos en blanco
        // para no dejar el editor trabado en "cargando".
        if (!cancelled) init(createDocument(preset.label, preset))
      } finally {
        if (!cancelled) setReady(true)
      }
    }

    void boot()
    return () => {
      cancelled = true
    }
  }, [preset, init])

  // Autoguardado en el dispositivo.
  useEffect(() => {
    if (!ready) return
    setSaveState('guardando')
    const timer = setTimeout(() => {
      saveCurrent(doc)
        .then(() => setSaveState('guardado'))
        .catch(() => setSaveState('error'))
    }, 700)
    return () => clearTimeout(timer)
  }, [doc, ready, setSaveState])

  // Guarda el último cambio al salir del editor.
  const latestDoc = useRef(doc)
  latestDoc.current = doc
  useEffect(() => {
    if (!ready) return
    return () => {
      void saveCurrent(latestDoc.current).catch(() => {})
    }
  }, [ready])

  // Atajos de teclado.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return

      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const store = useEditorStore.getState()

      if (mod && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) store.redo()
        else store.undo()
        return
      }
      if (mod && key === 'y') {
        event.preventDefault()
        store.redo()
        return
      }
      if (mod && key === 'd') {
        event.preventDefault()
        store.duplicateSelection()
        return
      }

      if (engineRef.current?.isEditingText()) return

      if (event.key === 'Escape') {
        engineRef.current?.discardSelection()
        store.select([])
        return
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        store.deleteSelection()
        return
      }

      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }
      const delta = arrows[event.key]
      if (delta && store.selection.length > 0) {
        event.preventDefault()
        const step = event.shiftKey ? NUDGE.big : NUDGE.step
        const page = store.doc.pages[0]
        if (!page) return
        const [dx, dy] = delta
        for (const nodeId of store.selection) {
          const node = page.nodes.find((candidate) => candidate.id === nodeId)
          if (!node || node.locked) continue
          store.run({
            type: 'updateNode',
            pageId: page.id,
            nodeId,
            patch: { x: node.x + dx * step, y: node.y + dy * step },
          })
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  function handleReset() {
    if (!window.confirm('¿Empezar de cero? Se borra el diseño guardado.')) return
    void clearCurrent().catch(() => {})
    init(createDocument(preset.label, preset))
  }

  if (!ready) {
    return (
      <div className="flex h-full items-center justify-center text-slate-500">
        <Loader2 size={20} className="animate-spin" />
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <TopBar
        engineRef={engineRef}
        onExit={onExit}
        onReset={handleReset}
        panelOpen={panelOpen}
        onTogglePanel={() => setPanelOpen((open) => !open)}
      />

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <ToolRail tool={tool} onChange={setTool} />
        <div className={panelOpen ? 'hidden lg:contents' : 'contents'}>
          <InsertPanel tool={tool} />
        </div>
        <CanvasStage engineRef={engineRef} />
        <aside className="hidden w-[288px] shrink-0 overflow-y-auto border-l border-line bg-surface p-4 lg:block">
          <PropertiesPanel />
        </aside>

        {/* Tablet: el panel ocupa el lugar de la bandeja de inserción, así el
            lienzo conserva altura y ningún control queda tapado. */}
        {panelOpen && (
          <aside className="hidden w-[288px] shrink-0 overflow-y-auto border-l border-line bg-surface p-4 md:block lg:hidden">
            <PanelHeader onClose={() => setPanelOpen(false)} />
            <PropertiesPanel />
          </aside>
        )}
      </div>

      {selection.length > 0 && !panelOpen && (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="fixed bottom-4 right-4 z-20 flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-white shadow-xl lg:hidden"
        >
          <SlidersHorizontal size={16} /> Editar elemento
        </button>
      )}

      {/* Celular: hoja inferior con su propio espacio. */}
      {panelOpen && (
        <section className="max-h-[38vh] shrink-0 overflow-y-auto border-t border-line bg-surface p-4 md:hidden">
          <PanelHeader onClose={() => setPanelOpen(false)} hint />
          <PropertiesPanel />
        </section>
      )}
    </div>
  )
}

function PanelHeader({ onClose, hint = false }: { onClose: () => void; hint?: boolean }) {
  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Editar elemento
        </span>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-slate-300 hover:bg-surface-2"
        >
          <X size={14} /> Listo
        </button>
      </div>
      {hint && (
        <p className="mb-3 text-[11px] leading-relaxed text-slate-500">
          El lienzo queda arriba: arrastrá los tiradores de las esquinas para cambiar el
          tamaño, o usá los campos de abajo.
        </p>
      )}
    </>
  )
}
