import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { Clapperboard, Music, Pause, Play, X } from 'lucide-react'
import { createTextNode, nodeLabel } from '../../lib/document/factory'
import type { Page, SceneNode } from '../../lib/document/schema'
import type { CanvasEngine } from '../../lib/editor/engine'
import { isLoopPreset, motionEndTime } from '../../lib/editor/motion'
import { useEditorStore } from '../../lib/editor/store'
import { loadVideoAsset } from '../../lib/storage/local'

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
  const selection = useEditorStore((state) => state.selection)
  const [playing, setPlaying] = useState(false)
  const [keyframeTime, setKeyframeTime] = useState('0')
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
  const captionNodes = page ? page.nodes.filter((node) => node.type === 'text' && node.videoCaption) : []
  const videoNodes = page ? page.nodes.filter((node) => node.type === 'image' && node.mediaType === 'video') : []
  const selectedNode = page?.nodes.find((node) => node.id === selection[0])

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
        const sceneClips = scenePage.nodes.filter((node) => node.type === 'image' && node.mediaType === 'video')
        const clipDuration = sceneClips.reduce((max, node) => node.type === 'image' ? Math.max(max, ((node.videoTrimEnd ?? node.videoDuration ?? 0) - (node.videoTrimStart ?? 0)) / (node.videoPlaybackRate ?? 1)) : max, 0)
        const duration = Math.max(sceneDuration(scenePage), clipDuration)
        const clipCleanups: Array<() => void> = []
        await Promise.all(sceneClips.map(async (node) => {
          if (node.type !== 'image' || !node.videoAssetId) return
          const asset = await loadVideoAsset(node.videoAssetId).catch(() => null)
          if (!asset) return
          const url = URL.createObjectURL(asset.blob)
          const video = document.createElement('video')
          video.preload = 'auto'
          video.muted = node.videoMuted ?? false
          video.volume = node.videoVolume ?? 1
          video.playsInline = true
          video.src = url
          await new Promise<void>((resolve) => {
            video.onloadedmetadata = () => resolve()
            video.onerror = () => resolve()
          })
          if (!video.videoWidth) { URL.revokeObjectURL(url); return }
          const start = node.videoTrimStart ?? 0
          const end = node.videoTrimEnd ?? asset.duration
          const reverse = node.videoReverse ?? false
          video.currentTime = reverse
            ? Math.max(start, end - 0.05)
            : Math.min(start, Math.max(0, asset.duration - 0.05))
          await new Promise<void>((resolve) => {
            if (video.readyState >= 2) resolve()
            else { video.onseeked = () => resolve(); window.setTimeout(resolve, 1500) }
          })
          video.playbackRate = node.videoPlaybackRate ?? 1
          const engine = engineRef.current
          engine?.setVideoFrame(node.id, video)
          let frame = 0
          if (reverse) {
            let previous = 0
            const reverseTick = (now: number) => {
              if (!previous) previous = now
              const elapsed = Math.min(0.1, (now - previous) / 1000)
              previous = now
              const nextTime = video.currentTime - elapsed * (node.videoPlaybackRate ?? 1)
              if (nextTime <= start) {
                video.pause()
                video.currentTime = start
                engine?.setVideoFrame(node.id, video)
                return
              }
              video.currentTime = nextTime
              engine?.setVideoFrame(node.id, video)
              frame = requestAnimationFrame(reverseTick)
            }
            frame = requestAnimationFrame(reverseTick)
          } else {
            await video.play().catch(() => {})
            const tick = () => {
              if (video.currentTime >= end || video.ended) {
                video.pause()
                return
              }
              engine?.setVideoFrame(node.id, video)
              frame = requestAnimationFrame(tick)
            }
            frame = requestAnimationFrame(tick)
          }
          clipCleanups.push(() => {
            cancelAnimationFrame(frame)
            video.pause()
            engine?.setVideoFrame(node.id, null)
            URL.revokeObjectURL(url)
          })
        }))
        const stop = engineRef.current?.playMotion(duration)
        const started = performance.now()
        while (performance.now() - started < duration * 1000 && !stopRef.current) {
          await sleep(120)
        }
        stop?.()
        clipCleanups.forEach((cleanup) => cleanup())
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
        <button
          type="button"
          onClick={() => {
            if (!page) return
            const caption = createTextNode(page, 'Escribí tu subtítulo')
            caption.x = Math.round(page.width * 0.1)
            caption.y = Math.round(page.height * 0.78)
            caption.width = Math.round(page.width * 0.8)
            caption.height = Math.round(page.height * 0.12)
            caption.fontSize = Math.max(24, Math.round(page.width * 0.035))
            caption.fill = '#ffffff'
            caption.videoCaption = { start: 0, end: Math.min(activeDuration, 3) }
            run({ type: 'addNode', pageId: page.id, node: caption })
            select([caption.id])
          }}
          className="h-7 rounded-full border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-violet-900 hover:bg-accent/20"
        >
          + Subtítulo
        </button>
        <div className="flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-1">
          <span className="text-[10px] text-[#7d6b91]">Fotograma</span>
          <input aria-label="Segundo del fotograma clave" type="number" min="0" max={activeDuration} step="0.1" value={keyframeTime} onChange={(event) => setKeyframeTime(event.target.value)} className="w-12 bg-transparent text-xs text-violet-900 outline-none" />
          <button type="button" disabled={!selectedNode} onClick={() => {
            if (!page || !selectedNode) return
            const time = clamp(Number(keyframeTime) || 0, 0, 3600)
            const frame = { time, x: selectedNode.x, y: selectedNode.y, width: selectedNode.width, height: selectedNode.height, rotation: selectedNode.rotation, opacity: selectedNode.opacity }
            const frames = [...(selectedNode.keyframes ?? []).filter((item) => Math.abs(item.time - time) > 0.001), frame].sort((a, b) => a.time - b.time)
            run({ type: 'updateNode', pageId: page.id, nodeId: selectedNode.id, patch: { keyframes: frames } })
          }} className="rounded-full bg-accent px-2 py-0.5 text-[10px] text-white disabled:opacity-40">+ Guardar</button>
          <span className="text-[10px] text-[#7d6b91]">{selectedNode?.keyframes?.length ?? 0}</span>
        </div>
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

      {videoNodes.length > 0 && (
        <div className="mb-2 space-y-2 rounded-lg border border-accent/30 bg-accent/5 p-2">
          <span className="text-[11px] font-semibold text-violet-900">Clips importados</span>
          {videoNodes.map((node) => {
            if (node.type !== 'image') return null
            const start = node.videoTrimStart ?? 0
            const end = node.videoTrimEnd ?? node.videoDuration ?? 0
            const duration = node.videoDuration ?? end
            return (
              <div key={node.id} className="space-y-1 rounded-md bg-surface-2 p-2">
                <button type="button" onClick={() => select([node.id])} className="block max-w-full truncate text-left text-[11px] font-medium text-violet-900">
                  ▶ {nodeLabel(node)} · {node.videoDuration?.toFixed(1) ?? '—'} s
                </button>
                <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#7d6b91]">
                  <label className="flex items-center gap-1">Desde
                    <input aria-label="Inicio del clip" type="number" min="0" max={Math.max(0, end - 0.1)} step="0.1" value={start} onChange={(event) => {
                      const value = clamp(Number(event.target.value) || 0, 0, Math.max(0, end - 0.1))
                      run({ type: 'updateNode', pageId: page!.id, nodeId: node.id, patch: { videoTrimStart: value } })
                    }} className="w-16 rounded border border-line bg-surface px-1.5 py-1 text-violet-900" />
                  </label>
                  <label className="flex items-center gap-1">Hasta
                    <input aria-label="Fin del clip" type="number" min={Math.min(duration, start + 0.1)} max={duration} step="0.1" value={end} onChange={(event) => {
                      const value = clamp(Number(event.target.value) || duration, Math.min(duration, start + 0.1), duration)
                      run({ type: 'updateNode', pageId: page!.id, nodeId: node.id, patch: { videoTrimEnd: value } })
                    }} className="w-16 rounded border border-line bg-surface px-1.5 py-1 text-violet-900" />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={node.videoMuted ?? false} onChange={(event) => run({ type: 'updateNode', pageId: page!.id, nodeId: node.id, patch: { videoMuted: event.target.checked } })} />
                    Sin audio
                  </label>
                  <label className="flex items-center gap-1">Vol.
                    <input aria-label="Volumen del clip" type="range" min="0" max="1" step="0.05" value={node.videoVolume ?? 1} onChange={(event) => run({ type: 'updateNode', pageId: page!.id, nodeId: node.id, patch: { videoVolume: Number(event.target.value) } })} className="w-16 accent-violet-500" />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={node.videoReverse ?? false} onChange={(event) => run({ type: 'updateNode', pageId: page!.id, nodeId: node.id, patch: { videoReverse: event.target.checked } })} />
                    Invertir
                  </label>
                  <label className="flex items-center gap-1">Velocidad
                    <select aria-label="Velocidad del clip" value={node.videoPlaybackRate ?? 1} onChange={(event) => run({ type: 'updateNode', pageId: page!.id, nodeId: node.id, patch: { videoPlaybackRate: Number(event.target.value) } })} className="rounded border border-line bg-surface px-1.5 py-1 text-violet-900">
                      <option value="0.5">0,5×</option>
                      <option value="0.75">0,75×</option>
                      <option value="1">1×</option>
                      <option value="1.25">1,25×</option>
                      <option value="1.5">1,5×</option>
                      <option value="2">2×</option>
                      <option value="3">3×</option>
                      <option value="4">4×</option>
                    </select>
                  </label>
                  <span className="ml-auto">{Math.max(0, end - start).toFixed(1)} s seleccionados</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-gradient-to-r from-accent to-accent-2" style={{ marginLeft: `${duration ? (start / duration) * 100 : 0}%`, width: `${duration ? ((end - start) / duration) * 100 : 0}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      )}
      {captionNodes.length > 0 && (
        <div className="mb-2 space-y-1 rounded-lg border border-line bg-surface-2 p-2">
          <span className="text-[11px] font-semibold text-violet-900">Subtítulos de esta escena</span>
          {captionNodes.map((node) => {
            if (node.type !== 'text' || !node.videoCaption) return null
            return (
              <div key={node.id} className="flex flex-wrap items-center gap-2 text-[11px]">
                <button type="button" onClick={() => select([node.id])} className="min-w-0 flex-1 truncate text-left text-violet-900">
                  {node.text || 'Subtítulo'}
                </button>
                <label className="flex items-center gap-1 text-[#7d6b91]">
                  Desde
                  <input aria-label="Inicio del subtítulo" type="number" min="0" max={activeDuration} step="0.1" value={node.videoCaption.start} onChange={(event) => run({ type: 'updateNode', pageId: page!.id, nodeId: node.id, patch: { videoCaption: { ...node.videoCaption!, start: clamp(Number(event.target.value), 0, node.videoCaption!.end - 0.1) } } })} className="w-14 rounded border border-line bg-surface px-1 py-0.5 text-violet-900" />
                </label>
                <label className="flex items-center gap-1 text-[#7d6b91]">
                  Hasta
                  <input aria-label="Fin del subtítulo" type="number" min="0.1" max="3600" step="0.1" value={node.videoCaption.end} onChange={(event) => run({ type: 'updateNode', pageId: page!.id, nodeId: node.id, patch: { videoCaption: { ...node.videoCaption!, end: Math.max(node.videoCaption!.start + 0.1, Number(event.target.value)) } } })} className="w-14 rounded border border-line bg-surface px-1 py-0.5 text-violet-900" />
                </label>
              </div>
            )
          })}
        </div>
      )}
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
