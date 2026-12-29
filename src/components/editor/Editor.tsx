import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpToLine, Bold, Copy, ImagePlus, Italic, LayoutGrid, Loader2, Minus, Plus, SlidersHorizontal, Trash2, Underline, X } from 'lucide-react'
import { createDocument } from '../../lib/document/factory'
import { coverCropFor, prepareImage } from '../../lib/assets/image'
import { safeParseDocument } from '../../lib/document/schema'
import type { DesignDocument, SceneNode } from '../../lib/document/schema'
import { cargarLetra } from '../../lib/letras'
import type { CanvasEngine } from '../../lib/editor/engine'
import { useEditorStore } from '../../lib/editor/store'
import type { Preset } from '../../lib/formats'
import { clearCurrent, saveCurrent } from '../../lib/storage/local'
import CanvasStage from './CanvasStage'
import AiPanel from './AiPanel'
import TextScreen from './TextScreen'
import VideoTimeline from './VideoTimeline'
import InsertPanel from './InsertPanel'
import PropertiesPanel from './PropertiesPanel'
import ToolRail, { TOOLS, type Tool } from './ToolRail'
import TopBar from './TopBar'

type Props = {
  preset: Preset
  initialDoc?: DesignDocument | null
  onExit: () => void
}

const NUDGE = { step: 1, big: 10 }

export default function Editor({ preset, initialDoc, onExit }: Props) {
  const engineRef = useRef<CanvasEngine | null>(null)
  const changeImageRef = useRef<HTMLInputElement | null>(null)
  const [tool, setTool] = useState<Tool>('texto')
  const [ready, setReady] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [videoMode, setVideoMode] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  // Celular: catálogo temporal abierto desde la barra inferior y
  // administrador de páginas compacto. En escritorio no se usan.
  const [mobileToolOpen, setMobileToolOpen] = useState(false)
  const [mobilePagesOpen, setMobilePagesOpen] = useState(false)
  // Pantalla independiente de Texto (a pantalla completa, sin achicar el lienzo).
  const [textScreenOpen, setTextScreenOpen] = useState(false)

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

  async function cambiarImagenDesdeBarra(file: File) {
    if (!selectedNode || selectedNode.type !== 'image') return
    try {
      const prepared = await prepareImage(file)
      const base = {
        src: prepared.src,
        naturalWidth: prepared.width,
        naturalHeight: prepared.height,
      }
      if (
        (selectedNode.frameShape && selectedNode.frameShape !== 'rect') ||
        (selectedNode.radius ?? 0) > 0 ||
        selectedNode.clipPathData
      ) {
        patchSelection({
          ...base,
          crop: coverCropFor(selectedNode.width, selectedNode.height, prepared.width, prepared.height),
        })
      } else {
        const scale = Math.min(selectedNode.width / prepared.width, selectedNode.height / prepared.height)
        const width = Math.max(1, Math.round(prepared.width * scale))
        const height = Math.max(1, Math.round(prepared.height * scale))
        patchSelection({
          ...base,
          width,
          height,
          x: Math.round(selectedNode.x + selectedNode.width / 2 - width / 2),
          y: Math.round(selectedNode.y + selectedNode.height / 2 - height / 2),
          crop: { left: 0, top: 0, right: 0, bottom: 0 },
        })
      }
    } catch {
      window.alert('No se pudo leer esa imagen. Probá con otra.')
    }
  }

  const stripColor = (() => {
    if (!selectedNode) return '#7c5cff'
    const raw =
      selectedNode.type === 'svg'
        ? (selectedNode as { color?: string }).color
        : (selectedNode as { fill?: unknown }).fill
    return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#7c5cff'
  })()
  const textStripColor =
    selectedNode?.type === 'text' && /^#[0-9a-fA-F]{6}$/.test(selectedNode.fill)
      ? selectedNode.fill
      : '#111827'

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

  // Celular: el catálogo se cierra solo al aplicar algo (elemento
  // nuevo, selección en el lienzo o plantilla como página nueva) y
  // el lienzo recupera todo el ancho/alto.
  const prevSelectionRef = useRef(selection)
  useEffect(() => {
    const changed = prevSelectionRef.current !== selection
    prevSelectionRef.current = selection
    if (changed && selection.length > 0) setMobileToolOpen(false)
  }, [selection])
  const prevPageCountRef = useRef(doc.pages.length)
  useEffect(() => {
    if (doc.pages.length > prevPageCountRef.current) setMobileToolOpen(false)
    prevPageCountRef.current = doc.pages.length
  }, [doc.pages.length])

  // Guarda el último cambio al salir del editor.
  const latestDoc = useRef(doc)
  latestDoc.current = doc
  useEffect(() => {
    if (!ready) return
    return () => {
      void saveCurrent(latestDoc.current).catch(() => {})
    }
  }, [ready])

  // Pantalla de Texto a pantalla completa: al tocar un texto en el
  // lienzo se abre sola para editarlo (el lienzo no se achica).
  const prevTextSelectionRef = useRef<string | null>(null)
  useEffect(() => {
    const selected = selection.length === 1 ? selection[0]! : null
    const node = selected
      ? (doc.pages[activePageIndex]?.nodes.find((item) => item.id === selected) ?? null)
      : null
    if (selected && node?.type === 'text' && prevTextSelectionRef.current !== selected) {
      setTextScreenOpen(true)
    }
    prevTextSelectionRef.current = selected
  }, [selection, doc, activePageIndex])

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
      if (mod && key === 'x') {
        event.preventDefault()
        store.cutSelection()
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
        store.nudgeSelection(dx, dy, step)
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
        onToggleVideo={() => {
          setVideoMode((on) => {
            if (!on) setPanelOpen(false)
            return !on
          })
        }}
        videoActive={videoMode}
        onToggleAi={() => {
          setAiOpen((open) => {
            if (!open) setPanelOpen(false)
            return !open
          })
        }}
        aiActive={aiOpen}
      />

      {selectedNode && (
        <div className="flex h-12 shrink-0 items-center justify-start gap-1 overflow-x-auto border-b border-line bg-white/95 px-2 shadow-[0_8px_25px_-20px_rgba(0,0,0,.9)] backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:justify-center [&>button]:shrink-0 [&>label]:shrink-0 [&>span]:shrink-0">
          <button
            type="button"
            onClick={() => moveSelection('front')}
            className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-800 transition hover:bg-violet-50 hover:text-violet-950"
          >
            <ArrowUpToLine size={15} /> Al frente
          </button>
          <button
            type="button"
            onClick={duplicateSelection}
            className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-800 transition hover:bg-violet-50 hover:text-violet-950"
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
                  ? 'bg-accent/20 text-white'
                  : 'text-violet-800 hover:bg-violet-50 hover:text-violet-950'
              }`}
            >
              <Bold size={15} /> Negrita
            </button>
          )}
          {selectedNode.type === 'text' && (
            <>
              <button
                type="button"
                aria-pressed={selectedNode.fontStyle === 'italic'}
                aria-label="Cursiva"
                title="Cursiva"
                onClick={() =>
                  patchSelection({ fontStyle: selectedNode.fontStyle === 'italic' ? 'normal' : 'italic' })
                }
                className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition ${
                  selectedNode.fontStyle === 'italic'
                    ? 'bg-accent/20 text-white'
                    : 'text-violet-800 hover:bg-violet-50 hover:text-violet-950'
                }`}
              >
                <Italic size={15} /> Cursiva
              </button>
              <button
                type="button"
                aria-pressed={selectedNode.underline === true}
                aria-label="Subrayar"
                title="Subrayar"
                onClick={() => patchSelection({ underline: selectedNode.underline !== true })}
                className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition ${
                  selectedNode.underline === true
                    ? 'bg-accent/20 text-violet-950'
                    : 'text-violet-900 hover:bg-surface-2'
                }`}
              >
                <Underline size={15} /> Subrayar
              </button>
              <label
                title="Color del texto"
                className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-violet-900 transition hover:bg-surface-2"
              >
                <span
                  className="border-b-[3px] text-sm font-bold leading-none"
                  style={{ borderColor: textStripColor }}
                >
                  A
                </span>
                <input
                  type="color"
                  aria-label="Color del texto"
                  value={textStripColor}
                  onChange={(event) => patchSelection({ fill: event.target.value })}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
              <span className="flex items-center gap-0.5" aria-label="Tamaño del texto">
                <button
                  type="button"
                  aria-label="Achicar texto"
                  title="Achicar texto"
                  onClick={() => patchSelection({ fontSize: Math.max(6, selectedNode.fontSize - 4) })}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-violet-900 transition hover:bg-surface-2"
                >
                  <Minus size={14} />
                </button>
                <span className="min-w-10 text-center text-xs tabular-nums text-violet-800">
                  {Math.round(selectedNode.fontSize)}px
                </span>
                <button
                  type="button"
                  aria-label="Agrandar texto"
                  title="Agrandar texto"
                  onClick={() => patchSelection({ fontSize: selectedNode.fontSize + 4 })}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-violet-900 transition hover:bg-surface-2"
                >
                  <Plus size={14} />
                </button>
              </span>
            </>
          )}
          {selectedNode.type === 'image' && (
            <button
              type="button"
              onClick={() => changeImageRef.current?.click()}
              className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-900 transition hover:bg-surface-2"
            >
              <ImagePlus size={15} /> Cambiar foto
            </button>
          )}
          {(selectedNode.type === 'svg' ||
            selectedNode.type === 'rect' ||
            selectedNode.type === 'ellipse' ||
            selectedNode.type === 'star' ||
            selectedNode.type === 'triangle' ||
            selectedNode.type === 'heart' ||
            selectedNode.type === 'diamond') && (
            <label className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-900">
              Color
              <input
                type="color"
                aria-label="Color del elemento"
                value={stripColor}
                onChange={(event) =>
                  patchSelection(
                    selectedNode.type === 'svg'
                      ? { color: event.target.value }
                      : { fill: event.target.value, fillGradient: null },
                  )
                }
                className="h-6 w-8 cursor-pointer rounded-full border border-line bg-transparent p-0.5"
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => moveSelection('back')}
            className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-violet-900 transition hover:bg-surface-2"
          >
            <ArrowDownToLine size={15} /> Al fondo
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
          <input
            ref={changeImageRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Cambiar foto"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void cambiarImagenDesdeBarra(file)
            }}
          />
        </div>
      )}

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <ToolRail tool={tool} onChange={setTool} />
        <div className="contents">
          <InsertPanel tool={tool} engineRef={engineRef} mobileOpen={mobileToolOpen} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col max-md:order-1">
          <CanvasStage engineRef={engineRef} mobilePagesOpen={mobilePagesOpen} />
          {videoMode && <VideoTimeline engineRef={engineRef} />}
        </div>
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

      {textScreenOpen && (
        <TextScreen onClose={() => setTextScreenOpen(false)} />
      )}

      {aiOpen && <AiPanel onClose={() => setAiOpen(false)} />}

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

      {/* Celular: hoja flotante sobre el lienzo. No achica el lienzo:
          se superpone abajo y se cierra con Listo. Título/Subtítulo/
          Cuerpo solo aparecen al tocar Texto en la barra inferior. */}
      {panelOpen && (
        <section
          aria-label="Editar elemento"
          className="fixed inset-x-2 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 max-h-[42dvh] overflow-y-auto rounded-3xl border border-line bg-surface p-4 shadow-2xl shadow-violet-950/25 md:hidden"
        >
          <PanelHeader onClose={() => setPanelOpen(false)} hint />
          <PropertiesPanel onPreview={previewMotion} />
        </section>
      )}

      {/* Celular: categorías en barra inferior compacta (desplazable).
          Tocar una categoría abre su catálogo temporal; volver a
          tocarla lo cierra. Páginas abre el administrador compacto. */}
      <nav
        aria-label="Categorías"
        className="flex shrink-0 items-stretch gap-1 overflow-x-auto border-t border-line bg-[#2a1245] px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:hidden"
      >
        {TOOLS.map(({ id, label, icon: Icon }) => {
          const active = tool === id && mobileToolOpen
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (id === 'texto') {
                  setTextScreenOpen(true)
                  setMobileToolOpen(false)
                  setMobilePagesOpen(false)
                  setPanelOpen(false)
                  return
                }
                const same = tool === id
                setTool(id)
                setMobileToolOpen(same ? !mobileToolOpen : true)
                setPanelOpen(false)
                setMobilePagesOpen(false)
              }}
              className={`flex min-w-[3.4rem] shrink-0 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-[10px] transition ${
                active
                  ? 'bg-gradient-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/30'
                  : 'text-violet-800 hover:bg-surface-2/60 hover:text-violet-900'
              }`}
            >
              <Icon size={19} strokeWidth={1.8} />
              {label}
            </button>
          )
        })}
        <span className="mx-1 w-px shrink-0 bg-white/10" aria-hidden />
        <button
          type="button"
          aria-pressed={mobilePagesOpen}
          onClick={() => {
            setMobilePagesOpen((open) => !open)
            setMobileToolOpen(false)
            setPanelOpen(false)
          }}
          className={`flex min-w-[3.4rem] shrink-0 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-[10px] transition ${
            mobilePagesOpen
              ? 'bg-gradient-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/30'
              : 'text-violet-800 hover:bg-surface-2/60 hover:text-violet-900'
          }`}
        >
          <LayoutGrid size={19} strokeWidth={1.8} />
          Páginas ({doc.pages.length})
        </button>
      </nav>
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
