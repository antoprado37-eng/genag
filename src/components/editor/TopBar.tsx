import type { RefObject } from 'react'
import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  Clapperboard,
  Camera,
  Monitor,
  Square,
  Download,
  Film,
  Loader2,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from 'lucide-react'
import { motionEndTime } from '../../lib/editor/motion'
import type { CanvasEngine } from '../../lib/editor/engine'
import { useEditorStore } from '../../lib/editor/store'
import { copyDesignImage, downloadDesign, downloadJson, downloadPageImages, downloadPageImagesZip, safeFileName, type ExportFormat } from '../../lib/export/download'
import { downloadPdf, downloadPdfPages } from '../../lib/export/pdf'
import {
  defaultVideoQuality,
  downloadBlob,
  VIDEO_QUALITY_LABELS,
  videoSupport,
  type VideoQuality,
} from '../../lib/export/video'

type Props = {
  engineRef: RefObject<CanvasEngine | null>
  onExit: () => void
  onReset: () => void
  panelOpen: boolean
  onTogglePanel: () => void
  onToggleVideo?: () => void
  videoActive?: boolean
  onToggleAi?: () => void
  aiActive?: boolean
}

const FORMATS: Array<{ id: ExportFormat; label: string; hint: string }> = [
  { id: 'png', label: 'PNG', hint: 'Mejor calidad, fondo opcional' },
  { id: 'jpeg', label: 'JPG', hint: 'Más liviano para WhatsApp' },
  { id: 'webp', label: 'WebP', hint: 'Liviano y con buena calidad' },
]

const SAVE_LABEL: Record<string, string> = {
  inactivo: '',
  guardando: 'Guardando…',
  guardado: 'Guardado',
  error: 'No se pudo guardar',
}

/** Reproduce la música importada y la vuelca a una pista para el video. */
function startMixedAudio(src: string, volume: number) {
  const audio = new Audio(src)
  audio.loop = true
  audio.volume = volume
  const context = new AudioContext()
  const sourceNode = context.createMediaElementSource(audio)
  const gain = context.createGain()
  gain.gain.value = volume
  const destination = context.createMediaStreamDestination()
  sourceNode.connect(gain)
  gain.connect(destination)
  gain.connect(context.destination)
  void audio.play().catch(() => {})
  return {
    stream: destination.stream,
    stop: () => {
      try {
        audio.pause()
      } catch {
        // Ya estaba parado.
      }
      void context.close().catch(() => {})
    },
  }
}

export default function TopBar({ engineRef, onExit, onReset, panelOpen, onTogglePanel, onToggleVideo, videoActive, onToggleAi, aiActive }: Props) {
  const doc = useEditorStore((state) => state.doc)
  const canUndo = useEditorStore((state) => state.canUndo)
  const canRedo = useEditorStore((state) => state.canRedo)
  const undo = useEditorStore((state) => state.undo)
  const redo = useEditorStore((state) => state.redo)
  const saveState = useEditorStore((state) => state.saveState)
  const setName = useEditorStore((state) => state.setName)
  const [transparent, setTransparent] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfBleedMm, setPdfBleedMm] = useState(0)
  const [pagesBusy, setPagesBusy] = useState(false)
  const [zipBusy, setZipBusy] = useState(false)
  const [copiedImage, setCopiedImage] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [videoSeconds, setVideoSeconds] = useState(5)
  const [captureMode, setCaptureMode] = useState<'pantalla' | 'camara' | null>(null)
  const captureRecorder = useRef<MediaRecorder | null>(null)
  const captureStream = useRef<MediaStream | null>(null)
  const captureChunks = useRef<Blob[]>([])
  const [videoAllPages, setVideoAllPages] = useState(false)
  const sceneDurations = useEditorStore((state) => state.sceneDurations)
  const videoAudioSrc = useEditorStore((state) => state.videoAudioSrc)
  const videoAudioVolume = useEditorStore((state) => state.videoAudioVolume)
  const [videoQuality, setVideoQuality] = useState<VideoQuality>(defaultVideoQuality)
  const videoJob = useEditorStore((state) => state.videoJob)
  const setVideoJob = useEditorStore((state) => state.setVideoJob)
  // MP4 si el navegador lo permite (Chrome o Edge nuevos); si no, WebM.
  const video = useMemo(() => videoSupport(), [])

  const activePageIndex = useEditorStore((state) => state.activePageIndex)
  const page = doc.pages[activePageIndex] ?? doc.pages[0]

  function startRename() {
    setDraftName(doc.name)
    setRenaming(true)
  }

  function commitRename() {
    setName(draftName)
    setRenaming(false)
  }

  async function startCapture(mode: 'pantalla' | 'camara') {
    if (captureRecorder.current || typeof MediaRecorder === 'undefined') return
    try {
      const stream = mode === 'pantalla'
        ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        : await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      const mimeType = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ].find((type) => MediaRecorder.isTypeSupported(type))
      if (!mimeType) {
        stream.getTracks().forEach((track) => track.stop())
        window.alert('Este navegador no permite grabar en un formato compatible.')
        return
      }
      const recorder = new MediaRecorder(stream, { mimeType })
      captureStream.current = stream
      captureChunks.current = []
      captureRecorder.current = recorder
      setCaptureMode(mode)
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) captureChunks.current.push(event.data)
      }
      recorder.onstop = () => {
        const blob = new Blob(captureChunks.current, { type: mimeType })
        if (blob.size > 0) {
          downloadBlob(blob, `genag-${mode}-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`)
        }
        stream.getTracks().forEach((track) => track.stop())
        captureStream.current = null
        captureRecorder.current = null
        captureChunks.current = []
        setCaptureMode(null)
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder.state !== 'inactive') recorder.stop()
      }, { once: true })
      recorder.start(1000)
    } catch {
      captureStream.current?.getTracks().forEach((track) => track.stop())
      captureStream.current = null
      captureRecorder.current = null
      setCaptureMode(null)
      window.alert(mode === 'pantalla'
        ? 'No se pudo iniciar la grabación de pantalla. Revisá el permiso del navegador.'
        : 'No se pudo iniciar la cámara. Revisá el permiso del navegador.')
    }
  }

  function stopCapture() {
    const recorder = captureRecorder.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
  }

  async function handleVideo() {
    const engine = engineRef.current
    if (!engine || videoJob !== null) return
    setVideoJob(0)
    const scenes =
      videoAllPages && doc.pages.length > 1
        ? doc.pages.map((scenePage) => ({
            page: scenePage,
            transition: 'fade' as const,
            duration: Math.min(
              15,
              Math.max(
                2,
                sceneDurations[scenePage.id] ??
                  Math.max(2.5, motionEndTime(scenePage.nodes) + 0.5),
              ),
            ),
          }))
        : undefined
    const audio = videoAudioSrc ? startMixedAudio(videoAudioSrc, videoAudioVolume) : null
    try {
      const recorded = await engine.recordMotion({
        duration: videoSeconds,
        quality: videoQuality,
        onProgress: setVideoJob,
        scenes,
        audioTracks: audio?.stream.getAudioTracks(),
      })
      downloadBlob(recorded.blob, `${safeFileName(doc.name)}.${recorded.extension}`)
    } catch {
      window.alert('No se pudo grabar el video. Probá con una versión reciente de Chrome o Edge.')
    } finally {
      audio?.stop()
      setVideoJob(null)
    }
  }

  function handleExport(format: ExportFormat) {
    const engine = engineRef.current
    if (!engine) return
    try {
      downloadDesign(engine, {
        format,
        outputScale: 2,
        fileName: doc.name,
        transparent: transparent && format === 'png',
      })
    } catch {
      window.alert(
        'No se pudo exportar. Si usaste imágenes de otro sitio, puede ser un problema de permisos.',
      )
    }
  }

  async function handlePdf() {
    const engine = engineRef.current
    if (!engine) return
    try {
      await downloadPdf(engine, doc.name, pdfBleedMm)
    } catch {
      window.alert('No se pudo crear el PDF. Probá exportar una imagen en su lugar.')
    }
  }

  async function handlePdfAll() {
    const engine = engineRef.current
    if (!engine || pdfBusy) return
    setPdfBusy(true)
    try {
      await downloadPdfPages(engine, doc, doc.name, activePageIndex, pdfBleedMm)
    } catch {
      window.alert('No se pudo crear el PDF de todas las páginas.')
    } finally {
      setPdfBusy(false)
    }
  }

  async function handlePageImages() {
    const engine = engineRef.current
    if (!engine || pagesBusy) return
    setPagesBusy(true)
    try {
      await downloadPageImages(engine, doc, {
        fileName: doc.name,
        activePageIndex,
      })
    } catch {
      window.alert('No se pudieron exportar las páginas como imágenes.')
    } finally {
      setPagesBusy(false)
    }
  }

  async function handlePagesZip() {
    const engine = engineRef.current
    if (!engine || zipBusy) return
    setZipBusy(true)
    try {
      await downloadPageImagesZip(engine, doc, {
        fileName: doc.name,
        activePageIndex,
      })
    } catch {
      window.alert('No se pudo crear el ZIP de páginas.')
    } finally {
      setZipBusy(false)
    }
  }

  async function handleCopyImage() {
    const engine = engineRef.current
    if (!engine) return
    try {
      await copyDesignImage(engine)
      setCopiedImage(true)
      setTimeout(() => setCopiedImage(false), 2500)
    } catch {
      window.alert('No se pudo copiar la imagen. Probá descargarla en PNG.')
    }
  }

  return (
    <header
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      className="flex min-h-14 shrink-0 items-center gap-1.5 border-b border-line bg-white/95 px-2 py-1 shadow-[0_10px_35px_-24px_rgba(0,0,0,.95)] backdrop-blur-xl md:gap-2 md:px-3"
    >
      <img src="/brand/genag-logo.jpg" alt="Genag Studio" className="h-8 w-8 shrink-0 rounded-lg object-cover max-md:h-7 max-md:w-7 max-[399px]:hidden" />
      <div className="hidden shrink-0 leading-none sm:block">
        <div className="text-[13px] font-extrabold tracking-wide text-white">
          GENAG <span className="text-fuchsia-400">STUDIO</span>
        </div>
        <div className="mt-0.5 font-serif text-[10px] italic text-violet-200/70">
          Imaginá. Creá. Inspiró.
        </div>
      </div>
      <button
        type="button"
        onClick={onExit}
        className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-violet-800 hover:bg-violet-50 hover:text-violet-950"
      >
        <ArrowLeft size={16} /> <span className="hidden sm:inline">Inicio</span>
      </button>

      <div className="mx-1 hidden h-6 w-px bg-line sm:block" />

      <div className="min-w-0 flex-1">
        {renaming ? (
          <input
            autoFocus
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            onBlur={commitRename}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitRename()
              if (event.key === 'Escape') setRenaming(false)
            }}
            maxLength={120}
            aria-label="Nombre del diseño"
            className="w-full max-w-[11rem] rounded border border-accent/60 bg-white px-1.5 py-0.5 text-sm font-medium text-white focus:outline-none md:w-64 md:max-w-none"
          />
        ) : (
          <button
            type="button"
            onClick={startRename}
            title="Renombrar el diseño"
            className="w-full max-w-[11rem] truncate rounded px-1 -mx-1 text-left text-sm font-medium text-violet-900 hover:bg-surface-2 md:max-w-[20rem]"
          >
            {doc.name}
          </button>
        )}
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <span className="max-[399px]:hidden">
            {page ? `${page.width} × ${page.height}` : ''}
          </span>
          <span aria-hidden className="max-[399px]:hidden">·</span>
          <span className={saveState === 'error' ? 'text-rose-400' : undefined}>
            {saveState === 'guardando' ? (
              <span className="flex items-center gap-1">
                <Loader2 size={10} className="animate-spin" /> Guardando…
              </span>
            ) : (
              SAVE_LABEL[saveState]
            )}
          </span>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          title="Deshacer (Ctrl+Z)"
          disabled={!canUndo}
          onClick={undo}
          className="rounded-lg p-2 text-violet-800 hover:bg-surface-2 hover:text-violet-900 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          title="Rehacer (Ctrl+Shift+Z)"
          disabled={!canRedo}
          onClick={redo}
          className="rounded-lg p-2 text-violet-800 hover:bg-surface-2 hover:text-violet-900 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Redo2 size={16} />
        </button>

        <button
          type="button"
          title={panelOpen ? 'Cerrar propiedades' : 'Abrir propiedades'}
          aria-label="Propiedades"
          aria-pressed={panelOpen}
          onClick={onTogglePanel}
          className={`hidden rounded-lg p-2 hover:bg-surface-2 hover:text-violet-900 md:block lg:hidden ${
            panelOpen ? 'bg-accent/15 text-white' : 'text-violet-800'
          }`}
        >
          <SlidersHorizontal size={16} />
        </button>

        <button
          type="button"
          title="Empezar de cero"
          onClick={onReset}
          className="ml-1 hidden rounded-lg p-2 text-violet-800 hover:bg-surface-2 hover:text-violet-900 sm:block"
        >
          <RotateCcw size={16} />
        </button>

        {onToggleAi && (
          <button
            type="button"
            title="GENAG IA: pedí un diseño y te lo armo"
            aria-pressed={aiActive === true}
            aria-label="Abrir GENAG IA"
            onClick={onToggleAi}
            className={`ml-1 flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition max-md:px-2 ${
              aiActive
                ? 'bg-gradient-to-r from-accent to-accent-2 text-white shadow-lg shadow-accent/25'
                : 'text-violet-800 hover:bg-surface-2 hover:text-violet-950'
            }`}
          >
            <Sparkles size={15} />
            <span className="max-[399px]:hidden">IA</span>
          </button>
        )}

        {onToggleVideo && (
          <button
            type="button"
            title="Modo video: línea de tiempo"
            aria-label="Modo video"
            aria-pressed={videoActive === true}
            onClick={onToggleVideo}
            className={`ml-1 flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition max-md:px-2 ${
              videoActive
                ? 'bg-accent/25 text-white'
                : 'text-violet-800 hover:bg-surface-2 hover:text-violet-950'
            }`}
          >
            <Clapperboard size={15} />
            <span className="hidden sm:inline">Video</span>
          </button>
        )}

        <details className="relative ml-1">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-xl bg-gradient-to-r from-accent to-accent-2 px-3 py-2 text-sm font-medium text-white shadow-lg shadow-accent/25 transition hover:opacity-95 [&::-webkit-details-marker]:hidden">
            <Download size={15} />
            <span className="hidden sm:inline">Descargar</span>
            <ChevronDown size={13} className="max-sm:hidden" />
          </summary>
          <div className="absolute right-0 z-30 mt-1 w-60 rounded-xl border border-line bg-surface-2 p-1 shadow-2xl">
            <label className="mb-1 flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 hover:bg-surface">
              <input
                type="checkbox"
                checked={transparent}
                onChange={(event) => setTransparent(event.target.checked)}
                className="h-4 w-4 accent-[#7c5cff]"
              />
              <span className="flex flex-col">
                <span className="text-xs text-violet-900">PNG con fondo transparente</span>
                <span className="text-[10px] text-slate-500">Para logos y stickers</span>
              </span>
            </label>
            <div className="my-1 h-px bg-line" />
            {FORMATS.map((format) => (
              <button
                key={format.id}
                type="button"
                onClick={(event) => {
                  handleExport(format.id)
                  const details = event.currentTarget.closest('details')
                  if (details instanceof HTMLDetailsElement) details.open = false
                }}
                className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface"
              >
                <span className="text-sm text-violet-900">{format.label}</span>
                <span className="text-[10px] text-slate-500">{format.hint}</span>
              </button>
            ))}
            <div className="my-1 h-px bg-line" />
            <button
              type="button"
              onClick={(event) => {
                downloadJson(doc, doc.name)
                const details = event.currentTarget.closest('details')
                if (details instanceof HTMLDetailsElement) details.open = false
              }}
              className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface"
            >
              <span className="text-sm text-violet-900">Guardar copia (JSON)</span>
              <span className="text-[10px] text-slate-500">
                Respaldo completo para importar en otro dispositivo
              </span>
            </button>
            <label className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-violet-800">
              Sangrado de imprenta
              <select
                value={pdfBleedMm}
                onChange={(event) => setPdfBleedMm(Number(event.target.value))}
                aria-label="Sangrado de imprenta"
                className="rounded border border-line bg-surface px-2 py-1 text-xs text-violet-900"
              >
                <option value={0}>Sin sangrado</option>
                <option value={2}>2 mm</option>
                <option value={3}>3 mm</option>
                <option value={5}>5 mm</option>
              </select>
            </label>
            <button
              type="button"
              onClick={(event) => {
                void handlePdf()
                const details = event.currentTarget.closest('details')
                if (details instanceof HTMLDetailsElement) details.open = false
              }}
              className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface"
            >
              <span className="text-sm text-violet-900">PDF para imprimir</span>
              <span className="text-[10px] text-slate-500">
                Una página lista para la imprenta
              </span>
            </button>
            <button
              type="button"
              disabled={pdfBusy || doc.pages.length === 0}
              onClick={(event) => {
                void handlePdfAll()
                const details = event.currentTarget.closest('details')
                if (details instanceof HTMLDetailsElement) details.open = false
              }}
              className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="flex items-center gap-1.5 text-sm text-violet-900">
                {pdfBusy ? (
                  <>
                    <Loader2 size={13} className="animate-spin" /> Creando PDF…
                  </>
                ) : (
                  'PDF de todas las páginas'
                )}
              </span>
              <span className="text-[10px] text-slate-500">
                Un solo archivo, una hoja por página ({doc.pages.length}{' '}
                {doc.pages.length === 1 ? 'página' : 'páginas'})
              </span>
            </button>
            <button
              type="button"
              disabled={pagesBusy || doc.pages.length === 0}
              onClick={(event) => {
                void handlePageImages()
                const details = event.currentTarget.closest('details')
                if (details instanceof HTMLDetailsElement) details.open = false
              }}
              className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="flex items-center gap-1.5 text-sm text-violet-900">
                {pagesBusy ? (
                  <>
                    <Loader2 size={13} className="animate-spin" /> Exportando…
                  </>
                ) : (
                  'Todas las páginas en PNG'
                )}
              </span>
              <span className="text-[10px] text-slate-500">
                Una imagen por página, listo para carruseles
              </span>
            </button>
            <button
              type="button"
              disabled={zipBusy || doc.pages.length === 0}
              onClick={(event) => {
                void handlePagesZip()
                const details = event.currentTarget.closest('details')
                if (details instanceof HTMLDetailsElement) details.open = false
              }}
              className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="flex items-center gap-1.5 text-sm text-violet-900">
                {zipBusy ? (
                  <>
                    <Loader2 size={13} className="animate-spin" /> Creando ZIP…
                  </>
                ) : (
                  'Todas las páginas en ZIP'
                )}
              </span>
              <span className="text-[10px] text-slate-500">
                Un solo archivo con todas las imágenes adentro
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyImage()}
              className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface"
            >
              <span className="text-sm text-violet-900">
                {copiedImage ? '¡Imagen copiada!' : 'Copiar imagen'}
              </span>
              <span className="text-[10px] text-slate-500">
                Pegala en WhatsApp, Canva o donde quieras
              </span>
            </button>
            <div className="my-1 h-px bg-line" />
            <div className="px-3 py-1.5 text-[11px] font-medium text-violet-800">Grabación de pantalla y cámara</div>
            {captureMode ? (
              <button
                type="button"
                onClick={stopCapture}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-300 hover:bg-rose-500/10"
              >
                <Square size={14} /> Detener grabación y guardar
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void startCapture('pantalla')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-violet-900 hover:bg-surface"
                >
                  <Monitor size={14} /> Grabar pantalla
                </button>
                <button
                  type="button"
                  onClick={() => void startCapture('camara')}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-violet-900 hover:bg-surface"
                >
                  <Camera size={14} /> Grabar cámara
                </button>
              </>
            )}
            {video && (
              <>
                <div className="my-1 h-px bg-line" />
                <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span className="text-[11px] text-violet-800">Duración del video</span>
                  <select
                    value={videoSeconds}
                    onChange={(event) => setVideoSeconds(Number(event.target.value))}
                    aria-label="Duración del video"
                    disabled={videoJob !== null}
                    className="rounded border border-line bg-surface px-1.5 py-0.5 text-[11px] text-violet-900 focus:border-accent focus:outline-none"
                  >
                    <option value={3}>3 segundos</option>
                    <option value={5}>5 segundos</option>
                    <option value={8}>8 segundos</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span className="text-[11px] text-violet-800">Calidad</span>
                  <select
                    value={videoQuality}
                    onChange={(event) => setVideoQuality(event.target.value as VideoQuality)}
                    aria-label="Calidad del video"
                    disabled={videoJob !== null}
                    className="rounded border border-line bg-surface px-1.5 py-0.5 text-[11px] text-violet-900 focus:border-accent focus:outline-none"
                  >
                    {VIDEO_QUALITY_LABELS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label} · {item.hint}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 hover:bg-surface">
                  <input
                    type="checkbox"
                    checked={videoAllPages}
                    onChange={(event) => setVideoAllPages(event.target.checked)}
                    disabled={videoJob !== null}
                    className="h-4 w-4 accent-[#7c5cff]"
                  />
                  <span className="flex flex-col">
                    <span className="text-xs text-violet-900">Todas las páginas en orden</span>
                    <span className="text-[10px] text-slate-500">
                      Cada página es una escena, con la duración de la línea de tiempo
                    </span>
                  </span>
                </label>
                <button
                  type="button"
                  disabled={videoJob !== null}
                  onClick={(event) => {
                    void handleVideo()
                    const details = event.currentTarget.closest('details')
                    if (details instanceof HTMLDetailsElement) details.open = false
                  }}
                  className="flex w-full flex-col items-start rounded-lg px-3 py-2 text-left hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="flex items-center gap-1.5 text-sm text-violet-900">
                    {videoJob !== null ? (
                      <>
                        <Loader2 size={13} className="animate-spin" />
                        Grabando… {Math.round(videoJob * 100)} %
                      </>
                    ) : (
                      <>
                        <Film size={13} />
                        Video {video.extension.toUpperCase()}
                      </>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Con las animaciones, listo para reels y historias
                  </span>
                </button>
              </>
            )}
            <p className="px-3 py-1.5 text-[10px] text-slate-600">
              Se exporta al doble de resolución, con un tope de 12 MP.
            </p>
          </div>
        </details>
      </div>
    </header>
  )
}
