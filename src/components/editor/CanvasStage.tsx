import { useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpToLine, Bold, Copy, LayoutGrid, Maximize2, Minimize2, Minus, Plus, SlidersHorizontal, Smartphone, Trash2 } from 'lucide-react'
import { CanvasEngine, MAX_ZOOM, MIN_ZOOM, type Guide } from '../../lib/editor/engine'
import { useEditorStore } from '../../lib/editor/store'
import { coverCropFor, prepareImage } from '../../lib/assets/image'
import { createId, createImageNode } from '../../lib/document/factory'
import { saveAsset } from '../../lib/storage/local'
import { previewOfPage } from '../../lib/preview'
import { PreviewThumb } from '../PreviewThumb'

type Props = {
  engineRef: RefObject<CanvasEngine | null>
  /** Abre el panel de propiedades (botón editar de la barra flotante). */
  onOpenPanel?: () => void
}

type PinchStart = {
  zoom: number
  x: number
  y: number
  distance: number
  center: { x: number; y: number }
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export default function CanvasStage({ engineRef, onOpenPanel }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const doc = useEditorStore((state) => state.doc)
  const selection = useEditorStore((state) => state.selection)
  const activePageIndex = useEditorStore((state) => state.activePageIndex)
  const setActivePage = useEditorStore((state) => state.setActivePage)
  const addPage = useEditorStore((state) => state.addPage)
  const duplicatePage = useEditorStore((state) => state.duplicatePage)
  const deletePage = useEditorStore((state) => state.deletePage)
  const moveActivePage = useEditorStore((state) => state.moveActivePage)
  const moveSelection = useEditorStore((state) => state.moveSelection)
  const duplicateSelection = useEditorStore((state) => state.duplicateSelection)
  const deleteSelection = useEditorStore((state) => state.deleteSelection)
  const patchSelection = useEditorStore((state) => state.patchSelection)
  const [box, setBox] = useState({ width: 0, height: 0 })
  const [zoom, setZoom] = useState(1)
  const [guides, setGuides] = useState<Guide[]>([])
  const [safeZones, setSafeZones] = useState(false)
  const [showGrid, setShowGrid] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    const element = canvasRef.current
    if (!element) return

    const engine = new CanvasEngine(element, {
      onChange: (command) => useEditorStore.getState().run(command),
      onSelection: (ids) => useEditorStore.getState().select(ids),
      onView: (value) => setZoom(value),
      onGuides: (next) => setGuides(next),
    })
    engineRef.current = engine
    if (import.meta.env.DEV) {
      ;(window as unknown as { __estudio?: CanvasEngine }).__estudio = engine
      ;(window as unknown as { __estudioStore?: typeof useEditorStore }).__estudioStore =
        useEditorStore
    }

    return () => {
      engineRef.current = null
      if (import.meta.env.DEV) {
        delete (window as unknown as { __estudio?: CanvasEngine }).__estudio
        delete (window as unknown as { __estudioStore?: typeof useEditorStore }).__estudioStore
      }
      engine.dispose()
    }
  }, [engineRef])

  useEffect(() => {
    const element = containerRef.current
    if (!element) return

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect) return
      setBox({ width: rect.width, height: rect.height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  // Soltar una foto sobre el diseño: si cae sobre una imagen/marco, la
  // reemplaza conservando su lugar, tamaño y forma de recorte. Si cae en un
  // hueco, entra como imagen nueva ahí.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const onDragOver = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }

    const onDrop = async (event: DragEvent) => {
      const file = event.dataTransfer?.files?.[0]
      if (!file || !file.type.startsWith('image/')) return
      event.preventDefault()

      const engine = engineRef.current
      const canvasEl = canvasRef.current
      if (!engine || !canvasEl) return
      const rect = canvasEl.getBoundingClientRect()
      const view = engine.getViewport()
      const scale = engine.currentScale
      if (!rect.width || !rect.height || !scale) return

      const cx = ((event.clientX - rect.left) * canvasEl.width) / rect.width
      const cy = ((event.clientY - rect.top) * canvasEl.height) / rect.height
      const pageX = (cx - view.x) / view.zoom / scale
      const pageY = (cy - view.y) / view.zoom / scale

      const store = useEditorStore.getState()
      const page = store.doc.pages[store.activePageIndex] ?? store.doc.pages[0]
      if (!page) return

      const prepared = await prepareImage(file).catch(() => null)
      if (!prepared) return
      try {
        await saveAsset({
          id: createId('a'),
          name: file.name,
          src: prepared.src,
          width: prepared.width,
          height: prepared.height,
        })
      } catch {
        // Sin librería esta vez; el diseño no se afecta.
      }

      const target = [...page.nodes]
        .reverse()
        .find(
          (node) =>
            node.type === 'image' &&
            node.visible &&
            pageX >= node.x &&
            pageX <= node.x + node.width &&
            pageY >= node.y &&
            pageY <= node.y + node.height,
        )

      if (target) {
        const base = {
          src: prepared.src,
          naturalWidth: prepared.width,
          naturalHeight: prepared.height,
        }
        const targetFrame = target.type === 'image' ? target.frameShape : undefined
        const targetRadius = target.type === 'image' ? target.radius : undefined
        if ((targetFrame && targetFrame !== 'rect') || (targetRadius ?? 0) > 0) {
          store.run({
            type: 'updateNode',
            pageId: page.id,
            nodeId: target.id,
            patch: {
              ...base,
              crop: coverCropFor(target.width, target.height, prepared.width, prepared.height),
            },
          })
        } else {
          const fit = Math.min(target.width / prepared.width, target.height / prepared.height)
          const width = Math.max(1, Math.round(prepared.width * fit))
          const height = Math.max(1, Math.round(prepared.height * fit))
          store.run({
            type: 'updateNode',
            pageId: page.id,
            nodeId: target.id,
            patch: {
              ...base,
              width,
              height,
              x: Math.round(target.x + target.width / 2 - width / 2),
              y: Math.round(target.y + target.height / 2 - height / 2),
              crop: { left: 0, top: 0, right: 0, bottom: 0 },
            },
          })
        }
        store.select([target.id])
      } else {
        const node = createImageNode(page, prepared.src, prepared.width, prepared.height)
        node.x = Math.round(pageX - node.width / 2)
        node.y = Math.round(pageY - node.height / 2)
        store.addNode(node)
      }
    }

    container.addEventListener('dragover', onDragOver)
    container.addEventListener('drop', onDrop)
    return () => {
      container.removeEventListener('dragover', onDragOver)
      container.removeEventListener('drop', onDrop)
    }
  }, [engineRef])

  // Pellizco para acercar/alejar y arrastre con dos dedos para moverse por el
  // lienzo. Se intercepta en fase de captura para que Fabric no tome el segundo
  // dedo como un arrastre de objeto; el último dedo se deja pasar para que
  // Fabric cierre su propio gesto.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let start: PinchStart | null = null

    function canvasPoint(clientX: number, clientY: number) {
      const element = canvasRef.current
      if (!element) return { x: 0, y: 0 }
      const rect = element.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 }
      // El tamaño CSS del lienzo coincide con sus coordenadas lógicas; Fabric
      // aplica el zoom sobre ese mismo espacio.
      return { x: clientX - rect.left, y: clientY - rect.top }
    }

    function begin(event: TouchEvent) {
      const engine = engineRef.current
      const first = event.touches[0]
      const second = event.touches[1]
      if (!engine || !first || !second) return
      const view = engine.getViewport()
      const distance = Math.hypot(
        first.clientX - second.clientX,
        first.clientY - second.clientY,
      )
      start = {
        zoom: view.zoom,
        x: view.x,
        y: view.y,
        distance: Math.max(1, distance),
        center: canvasPoint(
          (first.clientX + second.clientX) / 2,
          (first.clientY + second.clientY) / 2,
        ),
      }
    }

    function onTouchStart(event: TouchEvent) {
      if (event.touches.length < 2) return
      begin(event)
      event.preventDefault()
      event.stopPropagation()
    }

    function onTouchMove(event: TouchEvent) {
      if (!start) return
      const engine = engineRef.current
      const first = event.touches[0]
      const second = event.touches[1]
      if (!engine || !first || !second) return

      event.preventDefault()
      event.stopPropagation()

      const distance = Math.max(
        1,
        Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
      )
      const center = canvasPoint(
        (first.clientX + second.clientX) / 2,
        (first.clientY + second.clientY) / 2,
      )
      const nextZoom = clamp(start.zoom * (distance / start.distance), MIN_ZOOM, MAX_ZOOM)

      // Mantiene bajo los dedos el mismo punto del documento mientras se
      // agranda, y acompaña el desplazamiento del centro del pellizco.
      const sceneX = (start.center.x - start.x) / start.zoom
      const sceneY = (start.center.y - start.y) / start.zoom
      engine.applyView(
        nextZoom,
        center.x - sceneX * nextZoom,
        center.y - sceneY * nextZoom,
      )
    }

    function onTouchEnd(event: TouchEvent) {
      if (!start) return
      if (event.touches.length === 0) {
        // Último dedo: que Fabric reciba el evento y cierre su gesto.
        start = null
        return
      }
      // Queda un dedo apoyado: se bloquea hasta que lo levante para no mover
      // un objeto sin querer después del pellizco.
      event.preventDefault()
      event.stopPropagation()
      if (event.touches.length >= 2) begin(event)
    }

    function onTouchCancel() {
      start = null
    }

    function onGesture(event: Event) {
      // Safari/iOS: evita el zoom de página sobre el lienzo.
      event.preventDefault()
    }

    container.addEventListener('touchstart', onTouchStart, { capture: true, passive: false })
    container.addEventListener('touchmove', onTouchMove, { capture: true, passive: false })
    container.addEventListener('touchend', onTouchEnd, { capture: true, passive: false })
    container.addEventListener('touchcancel', onTouchCancel, { capture: true })
    container.addEventListener('gesturestart', onGesture)
    container.addEventListener('gesturechange', onGesture)

    return () => {
      container.removeEventListener('touchstart', onTouchStart, { capture: true })
      container.removeEventListener('touchmove', onTouchMove, { capture: true })
      container.removeEventListener('touchend', onTouchEnd, { capture: true })
      container.removeEventListener('touchcancel', onTouchCancel, { capture: true })
      container.removeEventListener('gesturestart', onGesture)
      container.removeEventListener('gesturechange', onGesture)
    }
  }, [engineRef])

  const page = doc.pages[activePageIndex] ?? doc.pages[0]
  const activeIndex = page ? doc.pages.indexOf(page) : 0
  const selectedNode =
    selection.length === 1 ? page?.nodes.find((node) => node.id === selection[0]) : undefined

  useEffect(() => {
    const engine = engineRef.current
    if (!engine || !page || box.width <= 0 || box.height <= 0) return

    const padding = box.width < 640 ? 12 : 56
    const availableWidth = Math.max(80, box.width - padding)
    const availableHeight = Math.max(80, box.height - padding)
    const aspect = page.width / page.height

    let width = availableWidth
    let height = width / aspect
    if (height > availableHeight) {
      height = availableHeight
      width = height * aspect
    }

    engine.render({ ...doc, pages: [page] }, Math.round(width), Math.round(height))
  }, [doc, page, box, engineRef])

  useEffect(() => {
    engineRef.current?.setSelection(selection)
  }, [selection, engineRef])

  const canZoomOut = zoom > MIN_ZOOM + 0.001
  const canZoomIn = zoom < MAX_ZOOM - 0.001
  const isPortrait = Boolean(page && page.height > page.width * 1.2)

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    } else {
      void containerRef.current?.requestFullscreen().catch(() => {})
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative flex min-h-0 min-w-0 flex-1 touch-none items-center justify-center overflow-hidden bg-[#efe9fa] bg-[radial-gradient(circle_at_1px_1px,rgba(124,58,237,0.16)_1px,transparent_0)] bg-[size:18px_18px] px-2 pb-20 pt-28 md:px-6 md:pb-24 md:pt-28 lg:pt-20"
    >
      <div className="relative rounded-[2px] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.85)]">
        <canvas ref={canvasRef} />
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden>
          {safeZones && isPortrait && (
            <>
              <div className="absolute inset-x-0 top-0 h-[13%] border-b border-dashed border-cyan-300/70 bg-cyan-400/5" />
              <div className="absolute inset-x-0 bottom-0 h-[17%] border-t border-dashed border-cyan-300/70 bg-cyan-400/5" />
              <div className="absolute bottom-[17%] right-0 top-[13%] w-[8%] border-l border-dashed border-cyan-300/70 bg-cyan-400/5" />
            </>
          )}
          {showGrid && (
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(124, 92, 255, 0.20) 1px, transparent 1px), linear-gradient(to bottom, rgba(124, 92, 255, 0.20) 1px, transparent 1px)',
                backgroundSize: '10% 10%',
              }}
            />
          )}
          {guides.map((guide, index) =>
            guide.orientation === 'vertical' ? (
              <div
                key={`v${index}`}
                className="absolute top-0 h-full w-px bg-fuchsia-400 shadow-[0_0_4px_rgba(232,121,249,0.9)]"
                style={{ left: guide.position }}
              />
            ) : (
              <div
                key={`h${index}`}
                className="absolute left-0 h-px w-full bg-fuchsia-400 shadow-[0_0_4px_rgba(232,121,249,0.9)]"
                style={{ top: guide.position }}
              />
            ),
          )}
        </div>
      </div>

      <div className="absolute left-2 top-2 z-10 flex items-center gap-0.5 rounded-full border border-line bg-surface/95 p-1 shadow-xl backdrop-blur md:left-4 md:top-4">
        <button
          type="button"
          title="Alejar"
          aria-label="Alejar"
          disabled={!canZoomOut}
          onClick={() => engineRef.current?.zoomBy(1 / 1.5)}
          className="rounded-full p-1.5 text-violet-900 hover:bg-surface-2 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Minus size={15} />
        </button>
        <button
          type="button"
          title="Ajustar a la pantalla"
          aria-label="Ajustar a la pantalla"
          onClick={() => engineRef.current?.resetView()}
          className="min-w-[3.25rem] rounded-full px-1 py-1 text-xs font-medium tabular-nums text-violet-900 hover:bg-surface-2 hover:text-violet-950"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          title="Acercar"
          aria-label="Acercar"
          disabled={!canZoomIn}
          onClick={() => engineRef.current?.zoomBy(1.5)}
          className="rounded-full p-1.5 text-violet-900 hover:bg-surface-2 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Plus size={15} />
        </button>
        {isPortrait && (
          <>
            <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
            <button
              type="button"
              title="Zonas seguras de historia/reel"
              aria-label="Mostrar zonas seguras"
              aria-pressed={safeZones}
              onClick={() => setSafeZones((value) => !value)}
              className={`rounded-full p-1.5 transition ${
                safeZones
                  ? 'bg-accent/20 text-violet-950'
                  : 'text-violet-900 hover:bg-surface-2 hover:text-violet-950'
              }`}
            >
              <Smartphone size={15} />
            </button>
          </>
        )}
        <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
        <button
          type="button"
          title="Mostrar rejilla"
          aria-label="Mostrar rejilla"
          aria-pressed={showGrid}
          onClick={() => setShowGrid((value) => !value)}
          className={`rounded-full p-1.5 transition ${
            showGrid
              ? 'bg-accent/20 text-violet-950'
              : 'text-violet-900 hover:bg-surface-2 hover:text-violet-950'
          }`}
        >
          <LayoutGrid size={15} />
        </button>
        <button
          type="button"
          title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          aria-pressed={isFullscreen}
          onClick={toggleFullscreen}
          className={`rounded-full p-1.5 transition ${
            isFullscreen
              ? 'bg-accent/20 text-violet-950'
              : 'text-violet-900 hover:bg-surface-2 hover:text-violet-950'
          }`}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>

      {selectedNode && (
        <div className="absolute left-2 top-16 z-20 flex items-center gap-1 rounded-full border border-line bg-white/95 p-1 shadow-xl shadow-violet-900/10 backdrop-blur lg:left-1/2 lg:top-4 lg:-translate-x-1/2">
          <button
            type="button"
            title="Al frente"
            aria-label="Al frente"
            onClick={() => moveSelection('front')}
            className="flex h-8 w-8 items-center justify-center rounded-full text-violet-900 transition hover:bg-surface-2"
          >
            <ArrowUpToLine size={16} />
          </button>
          <button
            type="button"
            title="Duplicar"
            aria-label="Duplicar"
            onClick={duplicateSelection}
            className="flex h-8 w-8 items-center justify-center rounded-full text-violet-900 transition hover:bg-surface-2"
          >
            <Copy size={16} />
          </button>
          {selectedNode.type === 'text' && (
            <button
              type="button"
              title="Negrita"
              aria-label="Negrita"
              aria-pressed={selectedNode.fontWeight === 700}
              onClick={() =>
                patchSelection({ fontWeight: selectedNode.fontWeight === 700 ? 400 : 700 })
              }
              className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
                selectedNode.fontWeight === 700
                  ? 'bg-accent/20 text-violet-950'
                  : 'text-violet-900 hover:bg-surface-2'
              }`}
            >
              <Bold size={16} />
            </button>
          )}
          <button
            type="button"
            title="Al fondo"
            aria-label="Al fondo"
            onClick={() => moveSelection('back')}
            className="flex h-8 w-8 items-center justify-center rounded-full text-violet-900 transition hover:bg-surface-2"
          >
            <ArrowDownToLine size={16} />
          </button>
          <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
          {onOpenPanel && (
            <button
              type="button"
              title="Editar elemento"
              aria-label="Editar elemento"
              onClick={onOpenPanel}
              className="flex h-8 w-8 items-center justify-center rounded-full text-violet-900 transition hover:bg-surface-2"
            >
              <SlidersHorizontal size={16} />
            </button>
          )}
          <button
            type="button"
            title="Borrar"
            aria-label="Borrar"
            onClick={deleteSelection}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-100 text-rose-600 transition hover:bg-rose-200"
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}

      <div className="absolute bottom-2 left-1/2 z-10 flex max-w-[94vw] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-2xl border border-line bg-surface/95 p-1.5 shadow-xl backdrop-blur md:bottom-4">
        {doc.pages.map((pageItem, index) => (
          <button
            key={pageItem.id}
            type="button"
            title={`Página ${index + 1} · ${pageItem.width} × ${pageItem.height}`}
            aria-label={`Ir a la página ${index + 1}`}
            aria-current={index === activeIndex}
            onClick={() => setActivePage(index)}
            className={`flex shrink-0 flex-col items-center gap-1 rounded-xl px-1.5 py-1.5 transition ${
              index === activeIndex
                ? 'bg-accent/20 ring-1 ring-accent/60'
                : 'hover:bg-surface-2'
            }`}
          >
            <PreviewThumb preview={previewOfPage(pageItem)} maxWidth={34} maxHeight={44} />
            <span
              className={`text-[10px] leading-none tabular-nums ${
                index === activeIndex ? 'text-white' : 'text-violet-900/60'
              }`}
            >
              {index + 1}
            </span>
          </button>
        ))}
        <span className="mx-0.5 h-10 w-px shrink-0 bg-line" aria-hidden />
        <button
          type="button"
          title="Mover página a la izquierda"
          aria-label="Mover página a la izquierda"
          disabled={activeIndex === 0}
          onClick={() => moveActivePage(-1)}
          className="shrink-0 rounded-full p-1.5 text-violet-900 hover:bg-surface-2 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowLeft size={15} />
        </button>
        <button
          type="button"
          title="Mover página a la derecha"
          aria-label="Mover página a la derecha"
          disabled={activeIndex >= doc.pages.length - 1}
          onClick={() => moveActivePage(1)}
          className="shrink-0 rounded-full p-1.5 text-violet-900 hover:bg-surface-2 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowRight size={15} />
        </button>
        <button
          type="button"
          title="Nueva página en blanco"
          aria-label="Nueva página en blanco"
          disabled={doc.pages.length >= 20}
          onClick={addPage}
          className="shrink-0 rounded-full p-1.5 text-violet-900 hover:bg-surface-2 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          title="Duplicar esta página"
          aria-label="Duplicar esta página"
          disabled={doc.pages.length >= 20}
          onClick={duplicatePage}
          className="shrink-0 rounded-full p-1.5 text-violet-900 hover:bg-surface-2 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Copy size={15} />
        </button>
        <button
          type="button"
          title="Borrar esta página"
          aria-label="Borrar esta página"
          disabled={doc.pages.length <= 1}
          onClick={deletePage}
          className="shrink-0 rounded-full p-1.5 text-violet-900 hover:bg-surface-2 hover:text-rose-400 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  )
}
