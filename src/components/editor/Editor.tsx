import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpToLine, Bold, Copy, FlipHorizontal2, Loader2, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { createDocument } from '../../lib/document/factory'
import { safeParseDocument } from '../../lib/document/schema'
import type { DesignDocument, SceneNode } from '../../lib/document/schema'
import { cargarLetra } from '../../lib/letras'
import type { CanvasEngine } from '../../lib/editor/engine'
import { useEditorStore } from '../../lib/editor/store'
import type { Preset } from '../../lib/formats'
import { clearCurrent, saveCurrent } from '../../lib/storage/local'
import CanvasStage from './CanvasStage'
import InsertPanel from './InsertPanel'
import PropertiesPanel from './PropertiesPanel'
import ToolRail, { type Tool } from './ToolRail'
import TopBar from './TopBar'

type Props = {
  preset: Preset
  initialDoc?: DesignDocument | null
  onExit: () => void
}

const NUDGE = { step: 1, big: 10 }

export default function Editor({ preset, initialDoc, onExit }: Props) {
  const engineRef = useRef<CanvasEngine | null>(null)
  const [tool, setTool] = useState<Tool>('texto')
  const [ready, setReady] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)

  const init = useEditorStore((state) => state.init)
  const doc = useEditorStore((state) => state.doc)
  const selection = useEditorStore((state) => state.selection)
  const activePageIndex = useEditorStore((state) => state.activePageIndex)
  const moveSelection = useEditorStore((state) => state.moveSelection)
  const duplicateSelection = useEditorStore((state) => state.duplicateSelection)
  const deleteSelection = useEditorStore((state) => state.deleteSelection)
  const patchSelection = useEditorStore((state) => state.patchSelection)
  const setSaveState = useEditorStore((state) => state.setSaveState)
  const videoJob = useEditorStore((state) => state.videoJob)

  // Reproduce las animaciones en el lienzo sin tocar el documento.
  const previewMotion = useCallback(() => engineRef.current?.playMotion(), [])

  const activePage = doc.pages[activePageIndex] ?? doc.pages[0]
  const selectedNode =
    selection.length === 1 ? activePage?.nodes.find((node) => node.id === selection[0]) : undefined

  // Abre el proyecto elegido o arranca un diseño nuevo. Nunca reutiliza un
  // guardado por su tamaño: cada diseño es un proyecto independiente.
  useEffect(() => {
    const parsed = initialDoc ? safeParseDocument(initialDoc) : null
    let activo = true
    // El lienzo necesita las letras descargadas antes de dibujar.
    const usadas: string[] = []
    const recoletar = (nodes: SceneNode[]) => {
      for (const node of nodes) {
        if (node.type === 'text') usadas.push(node.fontFamily)
        else if (node.type === 'group') recoletar(node.children)
      }
    }
    if (parsed?.ok) parsed.document.pages.forEach((page) => recoletar(page.nodes))
    const iniciales = ['Montserrat', 'Anton', "'Bebas Neue'", ...usadas]
    void Promise.allSettled(iniciales.map(cargarLetra)).then(() => {
      if (!activo) return
      if (parsed?.ok) init(parsed.document)
      else init(createDocument(preset.label, preset))
      setReady(true)
    })
    return () => {
      activo = false
    }
  }, [preset, initialDoc, init])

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

      // Mientras se graba el video el diseño tiene que quedar quieto.
      if (store.videoJob !== null) {
        if (mod || event.key === 'Delete' || event.key === 'Backspace') event.preventDefault()
        return
      }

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
      if (mod && key === 'g') {
        event.preventDefault()
        if (event.shiftKey) store.ungroupSelection()
        else store.groupSelection()
        return
      }
      if (mod && (key === ']' || key === '}')) {
        event.preventDefault()
        store.moveSelection(event.shiftKey ? 'front' : 'forward')
        return
      }
      if (mod && (key === '[' || key === '{')) {
        event.preventDefault()
        store.moveSelection(event.shiftKey ? 'back' : 'backward')
        return
      }
      if (mod && key === 'c') {
        // No pisamos el copiado de texto cuando hay algo seleccionado en un input.
        store.copySelection()
        return
      }
      if (mod && key === 'v') {
        event.preventDefault()
        store.pasteClipboard()
        return
      }
      if (mod && key === 'a') {
        event.preventDefault()
        store.selectAll()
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
        const page = store.doc.pages[store.activePageIndex] ?? store.doc.pages[0]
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
      <div className="flex h-full items-center justify-center text-[#7d6b91]">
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

      {selectedNode && (
        <div className="flex h-12 shrink-0 items-center justify-center gap-1 border-b border-line bg-white px-2 shadow-sm">
          <button
            type="button"
            onClick={() => moveSelection('front')}
            className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-900 transition hover:bg-surface-2"
          >
            <ArrowUpToLine size={15} /> Al frente
          </button>
          <button
            type="button"
            onClick={duplicateSelection}
            className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-900 transition hover:bg-surface-2"
          >
            <Copy size={15} /> Duplicar
          </button>
          {selectedNode.type === 'text' && (
            <button
              type="button"
              aria-pressed={selectedNode.fontWeight === 700}
              onClick={() =>
                patchSelection({ fontWeight: selectedNode.fontWeight === 700 ? 400 : 700 })
              }
              className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition ${
                selectedNode.fontWeight === 700
                  ? 'bg-accent/20 text-violet-950'
                  : 'text-violet-900 hover:bg-surface-2'
              }`}
            >
              <Bold size={15} /> Negrita
            </button>
          )}
          <button
            type="button"
            onClick={() => moveSelection('back')}
            className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-900 transition hover:bg-surface-2"
          >
            <ArrowDownToLine size={15} /> Al fondo
          </button>
          <button
            type="button"
            aria-pressed={selectedNode.flipX === true}
            title="Voltear de izquierda a derecha (mirar para el otro lado)"
            onClick={() => patchSelection({ flipX: selectedNode.flipX !== true })}
            className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition ${
              selectedNode.flipX === true
                ? 'bg-accent/20 text-violet-950'
                : 'text-violet-900 hover:bg-surface-2'
            }`}
          >
            <FlipHorizontal2 size={15} /> Voltear
          </button>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden />
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-900 transition hover:bg-surface-2 lg:hidden"
          >
            <SlidersHorizontal size={15} /> Editar
          </button>
          <button
            type="button"
            onClick={deleteSelection}
            className="flex h-8 items-center gap-1.5 rounded-full bg-rose-100 px-2.5 text-xs font-medium text-rose-600 transition hover:bg-rose-200"
          >
            <Trash2 size={15} /> Borrar
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <ToolRail tool={tool} onChange={setTool} />
        <div className={panelOpen ? 'hidden lg:contents' : 'contents'}>
          <InsertPanel tool={tool} />
        </div>
        <CanvasStage engineRef={engineRef} />
        <aside className="hidden w-[288px] shrink-0 overflow-y-auto border-l border-line bg-surface p-4 lg:block">
          <PropertiesPanel onPreview={previewMotion} />
        </aside>

        {/* Tablet: el panel ocupa el lugar de la bandeja de inserción, así el
            lienzo conserva altura y ningún control queda tapado. */}
        {panelOpen && (
          <aside className="hidden w-[288px] shrink-0 overflow-y-auto border-l border-line bg-surface p-4 md:block lg:hidden">
            <PanelHeader onClose={() => setPanelOpen(false)} />
            <PropertiesPanel onPreview={previewMotion} />
          </aside>
        )}
      </div>

      {videoJob !== null && (
        <div className="fixed inset-0 z-40" role="status" aria-live="polite">
          {/* Capa transparente: bloquea los clics pero deja ver el diseño. */}
          <div className="absolute inset-0" />
          <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-3 rounded-full border border-line bg-surface/95 px-4 py-2.5 shadow-2xl">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
            <span className="text-sm text-white">
              Grabando video… {Math.round(videoJob * 100)} %
            </span>
          </div>
        </div>
      )}

      {/* Celular: hoja inferior con su propio espacio. */}
      {panelOpen && (
        <section className="max-h-[38vh] shrink-0 overflow-y-auto border-t border-line bg-surface p-4 md:hidden">
          <PanelHeader onClose={() => setPanelOpen(false)} hint />
          <PropertiesPanel onPreview={previewMotion} />
        </section>
      )}
    </div>
  )
}

function PanelHeader({ onClose, hint = false }: { onClose: () => void; hint?: boolean }) {
  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7d6b91]">
          Editar elemento
        </span>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-violet-900 hover:bg-surface-2"
        >
          <X size={14} /> Listo
        </button>
      </div>
      {hint && (
        <p className="mb-3 text-[11px] leading-relaxed text-[#7d6b91]">
          El lienzo queda arriba: arrastrá los tiradores de las esquinas para cambiar el
          tamaño, o usá los campos de abajo.
        </p>
      )}
    </>
  )
}
