import { useEffect, useRef, useState, type RefObject } from 'react'
import { CanvasEngine } from '../../lib/editor/engine'
import { useEditorStore } from '../../lib/editor/store'

type Props = {
  engineRef: RefObject<CanvasEngine | null>
}

export default function CanvasStage({ engineRef }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const doc = useEditorStore((state) => state.doc)
  const selection = useEditorStore((state) => state.selection)
  const [box, setBox] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const element = canvasRef.current
    if (!element) return

    const engine = new CanvasEngine(element, {
      onChange: (command) => useEditorStore.getState().run(command),
      onSelection: (ids) => useEditorStore.getState().select(ids),
    })
    engineRef.current = engine
    if (import.meta.env.DEV) {
      ;(window as unknown as { __estudio?: CanvasEngine }).__estudio = engine
    }

    return () => {
      engineRef.current = null
      if (import.meta.env.DEV) delete (window as unknown as { __estudio?: CanvasEngine }).__estudio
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

  const page = doc.pages[0]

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

    engine.render(doc, Math.round(width), Math.round(height))
  }, [doc, page, box, engineRef])

  useEffect(() => {
    engineRef.current?.setSelection(selection)
  }, [selection, engineRef])

  return (
    <div
      ref={containerRef}
      className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.07)_1px,transparent_0)] bg-[size:18px_18px] p-2 md:p-6"
    >
      <div className="rounded-[2px] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.85)]">
        <canvas ref={canvasRef} />
      </div>
    </div>
  )
}
