import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { Clapperboard, Music, Pause, Play, X } from 'lucide-react'
import { nodeLabel } from '../../lib/document/factory'
import type { Page, SceneNode } from '../../lib/document/schema'
import type { CanvasEngine } from '../../lib/editor/engine'
import { isLoopPreset, motionEndTime } from '../../lib/editor/motion'
import { useEditorStore } from '../../lib/editor/store'

type Props = {
  engineRef: RefObject<CanvasEngine | null>
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export default function VideoTimeline({ engineRef }: Props) {
  const doc = useEditorStore((state) => state.doc)
  const activePageIndex = useEditorStore((state) => state.activePageIndex)
  const setActivePage = useEditorStore((state) => state.setActivePage)
  const sceneDurations = useEditorStore((state) => state.sceneDurations)
  const setSceneDuration = useEditorStore((state) => state.setSceneDuration)
  const videoAudioSrc = useEditorStore((state) => state.videoAudioSrc)
  const videoAudioVolume = useEditorStore((state) => state.videoAudioVolume)
  const setVideoAudio = useEditorStore((state) => state.setVideoAudio)
  const run = useEditorStore((state) => state.run)
  const select = useEditorStore((state) => state.select)
  const [playing, setPlaying] = useState(false)
  const [drag, setDrag] = useState<{ nodeId: string; delay: number; duration: number } | null>(null)
  const stopRef = useRef(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const page = doc.pages[activePageIndex] ?? doc.pages[0]

  function sceneDuration(scenePage: Page): number {
    return (
      sceneDurations[scenePage.id] ??
      clamp(Math.max(2.5, motionEndTime(scenePage.nodes) + 0.5), 1, 15)
    )
  }

  const activeDuration = page
    ? Math.max(sceneDuration(page), motionEndTime(page.nodes), 2.5)
    : 3
  const animatedNodes = page ? page.nodes.filter((node) => node.animation) : []

  async function playAll() {
    if (playing) {
      stopRef.current = true
      return
    }
    setPlaying(true)
    stopRef.current = false
    let audio: HTMLAudioElement | null = null
    if (videoAudioSrc) {
      audio = new Audio(videoAudioSrc)
      audio.volume = videoAudioVolume
      audio.loop = true
      void audio.play().catch(() => {})
    }
    try {
      for (let i = 0; i < doc.pages.length; i++) {
        if (stopRef.current) break
        const scenePage = doc.pages[i]!
        setActivePage(i)
        const duration = sceneDuration(scenePage)
        const stop = engineRef.current?.playMotion(duration)
        const started = performance.now()
        while (performance.now() - started < duration * 1000 && !stopRef.current) {
          await sleep(120)
        }
        stop?.()
      }
    } finally {
      audio?.pause()
      setPlaying(false)
    }
  }

  function startSceneResize(event: ReactPointerEvent, scenePage: Page) {
    event.preventDefault()
    event.stopPropagation()
    const startX = event.clientX
    const startDuration = sceneDuration(scenePage)
    const move = (moveEvent: PointerEvent) => {
      setSceneDuration(scenePage.id, startDuration + (moveEvent.clientX - startX) / 36)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  function startBarDrag(
    event: ReactPointerEvent,
    node: SceneNode & { animation: NonNullable<SceneNode['animation']> },
  ) {
    event.preventDefault()
    select([node.id])
    const track = event.currentTarget.parentElement
    if (!track) return
    const rect = track.getBoundingClientRect()
    const pxPerSec = rect.width / activeDuration
    const startX = event.clientX
    const originDelay = node.animation.delay
    const originDuration = node.animation.duration
    const resizing = (event.target as HTMLElement).dataset.drag === 'resize'
    let nextDelay = originDelay
    let nextDuration = originDuration
    const move = (moveEvent: PointerEvent) => {
      const delta = (moveEvent.clientX - startX) / pxPerSec
      if (resizing) {
        nextDuration = clamp(originDuration + delta, 0.2, 10)
      } else {
        nextDelay = clamp(originDelay + delta, 0, 10)
      }
      setDrag({ nodeId: node.id, delay: nextDelay, duration: nextDuration })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDrag(null)
      if (!page) return
      run({
        type: 'updateNode',
        pageId: page.id,
        nodeId: node.id,
        patch: {
          animation: { ...node.animation!, delay: nextDelay, duration: nextDuration },
        },
      })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <section className="max-h-72 shrink-0 overflow-y-auto border-t border-line bg-surface px-3 py-2" aria-label="Línea de tiempo de video">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-violet-900">
          <Clapperboard size={14} /> Línea de tiempo
        </span>
        <button
          type="button"
          onClick={() => void playAll()}
          className="flex h-7 items-center gap-1.5 rounded-full bg-gradient-to-r from-accent to-accent-2 px-3 text-xs font-medium text-white shadow-lg shadow-accent/25 transition hover:opacity-95"
        >
          {playing ? <Pause size={13} /> : <Play size={13} />}
          {playing ? 'Parar' : 'Reproducir'}
        </button>
        <span className="hidden text-[11px] text-[#7d6b91] md:inline">
          Cada página es una escena. Arrastrá los bordes para cambiar duraciones.
        </span>
        <div className="ml-auto flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="audio/*"
            className="hidden"
            aria-label="Importar música"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) setVideoAudio(URL.createObjectURL(file))
            }}
          />
          {!videoAudioSrc ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 text-xs text-violet-900 transition hover:border-accent/60 hover:text-violet-950"
            >
              <Music size={13} /> Agregar música
            </button>
          ) : (
            <>
              <Music size={13} className="text-[#7d6b91]" />
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(videoAudioVolume * 100)}
                aria-label="Volumen de la música"
                onChange={(event) =>
                  setVideoAudio(videoAudioSrc, Number(event.target.value) / 100)
                }
                className="w-20 accent-[#a855f7]"
              />
              <button
                type="button"
                aria-label="Quitar música"
                title="Quitar música"
                onClick={() => setVideoAudio(null)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-100 text-rose-600 transition hover:bg-rose-200"
              >
                <X size={13} />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="mb-2 flex gap-1 overflow-x-auto pb-1" aria-label="Escenas (páginas)">
        {doc.pages.map((scenePage, index) => {
          const duration = sceneDuration(scenePage)
          const active = index === activePageIndex
          return (
            <div
              key={scenePage.id}
              className={`relative h-11 shrink-0 rounded-lg border px-2 py-1 text-left transition ${
                active
                  ? 'border-accent bg-gradient-to-r from-accent to-accent-2 text-white shadow-lg shadow-accent/25'
                  : 'border-line bg-surface-2 text-violet-900 hover:border-accent/60'
              }`}
              style={{ width: Math.max(92, duration * 36) }}
            >
              <button
                type="button"
                onClick={() => setActivePage(index)}
                className="block h-full w-full text-left"
                aria-label={`Escena ${index + 1}`}
              >
                <span className="block text-[11px] font-medium leading-tight">Escena {index + 1}</span>
                <span className={`block text-[10px] leading-tight ${active ? 'text-white/80' : 'text-[#7d6b91]'}`}>
                  {duration.toFixed(1)} s
                </span>
              </button>
              <span
                aria-hidden
                title="Arrastrá para cambiar la duración"
                onPointerDown={(event) => startSceneResize(event, scenePage)}
                className="absolute right-0 top-0 h-full w-3 cursor-ew-resize touch-none rounded-r-lg hover:bg-white/20"
              />
            </div>
          )
        })}
      </div>

      {page && animatedNodes.length > 0 ? (
        <div className="space-y-1">
          {animatedNodes.map((node) => {
            const animation = node.animation!
            const isLoop = isLoopPreset(animation.preset)
            const shownDelay = drag?.nodeId === node.id ? drag.delay : animation.delay
            const shownDuration = drag?.nodeId === node.id ? drag.duration : animation.duration
            const leftPct = Math.min(98, (shownDelay / activeDuration) * 100)
            const widthPct = isLoop
              ? Math.max(4, 100 - leftPct)
              : Math.max(3, Math.min(100 - leftPct, (shownDuration / activeDuration) * 100))
            return (
              <div key={node.id} className="flex items-center gap-2">
                <span className="w-28 shrink-0 truncate text-[11px] text-violet-900/70" title={nodeLabel(node)}>
                  {nodeLabel(node)}
                </span>
                <div className="relative h-6 flex-1 rounded-md bg-surface-2">
                  <div
                    role="slider"
                    aria-label={`Animación de ${nodeLabel(node)}`}
                    tabIndex={0}
                    onPointerDown={(event) => startBarDrag(event, node as typeof node & { animation: NonNullable<SceneNode['animation']> })}
                    className="absolute top-1 h-4 cursor-grab touch-none rounded-full bg-gradient-to-r from-accent to-accent-2 shadow-md shadow-accent/25 active:cursor-grabbing"
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                  >
                    {!isLoop && (
                      <span
                        data-drag="resize"
                        title="Arrastrá para cambiar la duración"
                        className="absolute right-0 top-0 h-full w-2.5 cursor-ew-resize rounded-r-full hover:bg-white/25"
                      />
                    )}
                  </div>
                </div>
                <span className="w-20 shrink-0 text-right text-[10px] text-[#7d6b91]">
                  {animation.delay.toFixed(1)}s · {isLoop ? 'sigue' : `${animation.duration.toFixed(1)}s`}
                </span>
              </div>
            )
          })}
        </div>
      ) : (
        <p className="text-[11px] text-[#7d6b91]">
          Esta página no tiene animaciones todavía. Agregá una desde Propiedades → Animación y
          aparece acá para acomodar cuándo entra cada elemento.
        </p>
      )}
    </section>
  )
}
