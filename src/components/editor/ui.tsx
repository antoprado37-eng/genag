import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Pipette, Plus } from 'lucide-react'

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 scroll-mt-16 text-[11px] font-semibold uppercase tracking-wider text-[#7d6b91]">
      {children}
    </h2>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-xs text-slate-400">{label}</span>
      {children}
    </label>
  )
}

const inputClass =
  'w-full rounded-lg border border-white/[0.10] bg-[#1b1523] px-2.5 py-2 text-xs text-slate-100 shadow-inner focus:border-accent focus:outline-none'

export function NumberField({
  label,
  value,
  onChange,
  min = -100000,
  max = 100000,
  step = 1,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        className={`${inputClass} w-20 text-right`}
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (!Number.isFinite(next)) return
          onChange(Math.min(Math.max(next, min), max))
        }}
      />
    </Field>
  )
}

export function SliderField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  format,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step: number
  format?: (value: number) => string
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs text-slate-400">{label}</span>
        <span className="text-xs text-slate-200">{format ? format(value) : value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-line accent-accent"
      />
    </div>
  )
}

/** Paleta rápida completa (neutros, cálidos, verdes, azules, violetas, tierra). */
const SWATCH_COLORS = [
  '#000000', '#1f2937', '#374151', '#6b7280', '#9ca3af', '#d1d5db', '#f3f4f6', '#ffffff',
  '#7f1d1d', '#b91c1c', '#ef4444', '#f87171', '#fb923c', '#fdba74', '#f59e0b', '#fbbf24',
  '#fde68a', '#fef3c7', '#052e16', '#166534', '#22c55e', '#4ade80', '#a3e635', '#bef264',
  '#d9f99d', '#172554', '#1e3a8a', '#2563eb', '#3b82f6', '#60a5fa', '#38bdf8', '#7dd3fc',
  '#a5f3fc', '#581c87', '#7c3aed', '#a855f7', '#c084fc', '#db2777', '#ec4899', '#f472b6',
  '#f9a8d4', '#fecdd3', '#c6ff00', '#7c5cff', '#22d3ee', '#f43f5e', '#92400e', '#78350f',
  '#451a03', '#111827', '#0b0b0d', '#10b981',
  // Metálicos
  '#ffd700', '#daa520', '#b8860b', '#c9a227', '#f6e27a', '#8c6a1d',
  '#c0c0c0', '#e5e4e2', '#a8a8a8', '#f4f4f4', '#8a8d93',
  '#b87333', '#da8a67', '#e0bfb8', '#cd7f32', '#7a4a21',
]

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (max === min) return [0, 0, lightness]
  const delta = max - min
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let hue = 0
  if (max === r) hue = ((g - b) / delta + (g < b ? 6 : 0)) * 60
  else if (max === g) hue = ((b - r) / delta + 2) * 60
  else hue = ((r - g) / delta + 4) * 60
  return [hue, saturation, lightness]
}

function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l)
  const toHex = (v: number) => Math.round(v).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

/**
 * Rueda de color: anillo de tonos + disco de saturación. La claridad la
 * maneja el slider de Intensidad de abajo (o queda la que ya tenía).
 */
function ColorWheel({
  value,
  onPick,
}: {
  value: string
  onPick: (hex: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const size = 132
  const baseHex = toHex6(value)
  const [hue, saturation] = hexToHsl(baseHex)
  const innerRadius = size / 2 - 14
  const markerAngle = (hue * Math.PI) / 180
  const markerX = size / 2 + Math.cos(markerAngle) * saturation * innerRadius
  const markerY = size / 2 + Math.sin(markerAngle) * saturation * innerRadius

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    const imageData = context.createImageData(size, size)
    const center = size / 2
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - center
        const dy = y - center
        const dist = Math.hypot(dx, dy)
        if (dist > center) continue
        const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
        const inRing = dist > innerRadius
        const saturationAt = inRing ? 1 : dist / innerRadius
        const [r, g, b] = hslToRgb(angle, saturationAt, 0.5)
        const offset = (y * size + x) * 4
        imageData.data[offset] = r
        imageData.data[offset + 1] = g
        imageData.data[offset + 2] = b
        imageData.data[offset + 3] = 255
      }
    }
    context.putImageData(imageData, 0, 0)
  }, [])

  function pick(event: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const cx = rect.width / 2
    const cy = rect.height / 2
    const dx = event.clientX - rect.left - cx
    const dy = event.clientY - rect.top - cy
    const dist = Math.hypot(dx, dy)
    const maxDist = (rect.width / 2) * (innerRadius / (size / 2))
    const nextSaturation = Math.min(1, dist / Math.max(1, maxDist))
    const nextHue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
    onPick(hslToHex(nextHue, nextSaturation, 0.5))
  }

  return (
    <div className="mt-2 flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <canvas
          ref={canvasRef}
          width={size}
          height={size}
          role="slider"
          aria-label="Rueda de color: tocá para elegir tono y saturación"
          onPointerDown={(event) => {
            try {
              event.currentTarget.setPointerCapture(event.pointerId)
            } catch {
              // Puntero sintético sin captura: el toque igual se procesa.
            }
            pick(event)
          }}
          onPointerMove={(event) => {
            if (event.buttons > 0) pick(event)
          }}
          className="cursor-pointer touch-none rounded-full shadow-inner"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute h-3.5 w-3.5 rounded-full border-2 border-white shadow-md"
          style={{
            left: markerX - 7,
            top: markerY - 7,
            backgroundColor: baseHex,
          }}
        />
      </div>
      <span className="mt-1 text-[10px] text-[#9b8ab0]">
        Tocá la rueda para el tono; Intensidad ajusta claro/oscuro
      </span>
    </div>
  )
}

const CUSTOM_COLORS_KEY = 'genag-colores'
const CUSTOM_COLORS_EVENT = 'genag-colores-cambio'

function loadCustomColors(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_COLORS_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed)
      ? parsed.filter((c): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 24)
      : []
  } catch {
    return []
  }
}

function saveCustomColors(list: string[]) {
  try {
    localStorage.setItem(CUSTOM_COLORS_KEY, JSON.stringify(list))
  } catch {
    // Sin almacenamiento: los colores viven solo en esta sesión.
  }
  window.dispatchEvent(new Event(CUSTOM_COLORS_EVENT))
}

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const [canPick] = useState(
    () => typeof window !== 'undefined' && 'EyeDropper' in window,
  )
  const [customs, setCustoms] = useState<string[]>(() => loadCustomColors())

  useEffect(() => {
    const refresh = () => setCustoms(loadCustomColors())
    window.addEventListener(CUSTOM_COLORS_EVENT, refresh)
    return () => window.removeEventListener(CUSTOM_COLORS_EVENT, refresh)
  }, [])

  const currentHex = toHex6(value).toLowerCase()
  const alreadySaved = customs.some((color) => color.toLowerCase() === currentHex)

  function saveCurrent() {
    if (alreadySaved) return
    saveCustomColors([currentHex, ...customs].slice(0, 24))
  }

  const isHex = /^#[0-9a-fA-F]{3,8}$/.test(value)
  const baseHex = toHex6(value)
  const [hue, saturation, lightness] = isHex ? hexToHsl(baseHex) : [0, 0, 0.07]
  const alpha = value.length === 9 ? parseInt(value.slice(7, 9), 16) / 255 : 1

  function setShade(nextLightness: number) {
    const shaded = hslToHex(hue, saturation, nextLightness)
    onChange(
      alpha < 1
        ? `${shaded}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`
        : shaded,
    )
  }

  function setOpacity(next: number) {
    onChange(
      next >= 1
        ? baseHex
        : `${baseHex}${Math.round(next * 255).toString(16).padStart(2, '0')}`,
    )
  }

  async function pickFromScreen() {
    try {
      const EyeDropperCtor = (
        window as unknown as {
          EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> }
        }
      ).EyeDropper
      const result = await new EyeDropperCtor().open()
      onChange(result.sRGBHex)
    } catch {
      // El usuario canceló el cuentagotas.
    }
  }

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs text-slate-400">{label}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="color"
          value={toHex6(value)}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-10 cursor-pointer rounded-md border border-white/[0.10] bg-[#1b1523] p-0.5"
          aria-label={label}
        />
        {canPick && (
          <button
            type="button"
            aria-label={`Cuentagotas de ${label}`}
            title="Cuentagotas: tocá un color de la pantalla"
            onClick={() => void pickFromScreen()}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 text-xs text-slate-300 transition hover:border-accent/60 hover:text-slate-100"
          >
            <Pipette size={14} /> Cuentagotas
          </button>
        )}
        <div className="mt-2 grid grid-cols-8 gap-1">
          {SWATCH_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              title="Elegir color"
              aria-label={`Elegir color`}
              onClick={() => onChange(color)}
              className="h-6 w-full rounded-md border border-black/10 transition hover:scale-110"
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
        {isHex && (
          <ColorWheel
            value={baseHex}
            onPick={(hex) =>
              onChange(
                alpha < 1
                  ? `${hex}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`
                  : hex,
              )
            }
          />
        )}
        {isHex && (
          <div className="mt-2 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] text-slate-400">Intensidad</span>
              <input
                type="range"
                aria-label={`Intensidad de ${label}`}
                min={0}
                max={100}
                step={1}
                value={Math.round(lightness * 100)}
                onChange={(event) => setShade(Number(event.target.value) / 100)}
                className="h-3 flex-1 cursor-pointer appearance-none rounded-full border border-black/10 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-black/25 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
                style={{
                  background: `linear-gradient(90deg,#000000,${baseHex} 50%,#ffffff)`,
                }}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] text-slate-400">Opacidad</span>
              <input
                type="range"
                aria-label={`Opacidad de ${label}`}
                min={5}
                max={100}
                step={1}
                value={Math.round(alpha * 100)}
                onChange={(event) => setOpacity(Number(event.target.value) / 100)}
                className="h-3 flex-1 cursor-pointer appearance-none rounded-full border border-black/10 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-black/25 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
                style={{
                  background: `linear-gradient(90deg,transparent,${baseHex}), repeating-conic-gradient(#d6d3e0 0% 25%, #ffffff 0% 50%) 0 0 / 12px 12px`,
                }}
              />
              <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-slate-400">
                {Math.round(alpha * 100)}%
              </span>
            </div>
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400">Mis colores</span>
          {customs.map((color) => (
            <button
              key={color}
              type="button"
              title="Color guardado · Shift+clic borra"
              aria-label="Color guardado"
              onClick={(event) => {
                if (event.shiftKey) {
                  saveCustomColors(customs.filter((item) => item !== color))
                } else {
                  onChange(color)
                }
              }}
              className="h-6 w-6 rounded-full border border-black/15 transition hover:scale-110"
              style={{ backgroundColor: color }}
            />
          ))}
          <button
            type="button"
            disabled={alreadySaved}
            onClick={saveCurrent}
            className="flex h-6 items-center gap-1 rounded-full border border-dashed border-line px-2 text-[11px] text-slate-300 transition hover:border-accent/60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus size={11} /> Guardar actual
          </button>
          {customs.length > 0 && (
            <span className="text-[10px] text-[#9b8ab0]">(Shift + clic borra)</span>
          )}
        </div>
      </div>
    </div>
  )
}

export function IconButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
        active
          ? 'border-accent/60 bg-accent/25 text-slate-100'
          : 'border-line bg-surface-2 text-slate-400 hover:text-slate-100'
      } ${disabled ? 'cursor-not-allowed opacity-40' : ''}`}
    >
      {children}
    </button>
  )
}

/** Botón chico de opción: se usa para presets (sombras, animaciones, etc.). */
export function ChipButton({
  active = false,
  onClick,
  children,
}: {
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`h-8 rounded-lg border px-2.5 text-xs transition ${
        active
          ? 'border-accent/60 bg-accent/25 text-slate-100'
          : 'border-line bg-surface-2 text-slate-400 hover:text-slate-100'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * Selector de color 100% visual (sin códigos): paleta amplia, rueda de
 * espectro, favoritos/recientes y vista previa. Lo usa la pantalla de
 * Texto; el kit de marca (InsertPanel) queda aparte y no interfiere.
 */
export function VisualColorPicker({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const [customs, setCustoms] = useState<string[]>(() => loadCustomColors())
  const [recents, setRecents] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('genag-colores-recientes')
      const parsed = raw ? (JSON.parse(raw) as unknown) : []
      return Array.isArray(parsed)
        ? parsed.filter((c): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 12)
        : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    const refresh = () => setCustoms(loadCustomColors())
    window.addEventListener(CUSTOM_COLORS_EVENT, refresh)
    return () => window.removeEventListener(CUSTOM_COLORS_EVENT, refresh)
  }, [])

  const isHex = /^#[0-9a-fA-F]{3,8}$/.test(value)
  const baseHex = toHex6(value)
  const alpha = value.length === 9 ? parseInt(value.slice(7, 9), 16) / 255 : 1
  const currentHex = baseHex.toLowerCase()
  const isFavorite = customs.some((color) => color.toLowerCase() === currentHex)

  function rememberRecent(hex: string) {
    const next = [hex.toLowerCase(), ...recents.filter((c) => c.toLowerCase() !== hex.toLowerCase())].slice(0, 12)
    setRecents(next)
    try {
      localStorage.setItem('genag-colores-recientes', JSON.stringify(next))
    } catch {
      // Solo vive en esta sesión si no hay almacenamiento.
    }
  }

  function pick(hex: string) {
    onChange(hex)
    rememberRecent(hex)
  }

  function toggleFavorite() {
    if (isFavorite) {
      saveCustomColors(customs.filter((color) => color.toLowerCase() !== currentHex))
    } else {
      saveCustomColors([currentHex, ...customs].slice(0, 24))
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-[11px] font-medium text-violet-900/70">{label}</p>
        <div className="grid grid-cols-8 gap-1.5">
          {SWATCH_COLORS.map((swatch) => {
            const active = currentHex === swatch.toLowerCase()
            return (
              <button
                key={swatch}
                type="button"
                aria-label="Elegir color"
                aria-pressed={active}
                onClick={() => pick(swatch)}
                className={`h-9 w-full rounded-lg border transition hover:scale-105 ${
                  active ? 'border-accent ring-2 ring-accent/60' : 'border-black/10'
                }`}
                style={{ backgroundColor: swatch }}
              />
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        {isHex && (
          <ColorWheel
            value={baseHex}
            onPick={(hex) =>
              pick(alpha < 1 ? `${hex}${Math.round(alpha * 255).toString(16).padStart(2, '0')}` : hex)
            }
          />
        )}
        <div className="min-w-[9rem] flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <span className="h-10 w-14 shrink-0 rounded-xl border border-black/15 shadow-inner" style={{ backgroundColor: value }} aria-hidden />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-violet-950">Vista previa</p>
              <p className="text-[11px] text-[#7d6b91]">Tocá un color de arriba o de la rueda</p>
            </div>
            <button
              type="button"
              onClick={toggleFavorite}
              aria-pressed={isFavorite}
              className={`ml-auto flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition ${
                isFavorite
                  ? 'border-accent bg-accent/15 text-violet-950'
                  : 'border-line bg-surface text-violet-900 hover:border-accent/60'
              }`}
            >
              <Plus size={12} /> {isFavorite ? 'Favorito ✓' : 'Favorito'}
            </button>
          </div>
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-[11px] text-[#7d6b91]">Opacidad</span>
            <input
              type="range"
              aria-label={`Opacidad de ${label}`}
              min={5}
              max={100}
              step={1}
              value={Math.round(alpha * 100)}
              onChange={(event) => {
                const next = Number(event.target.value) / 100
                onChange(next >= 1 ? baseHex : `${baseHex}${Math.round(next * 255).toString(16).padStart(2, '0')}`)
              }}
              className="h-3 min-w-0 flex-1 cursor-pointer appearance-none rounded-full border border-black/10 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-black/25 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
              style={{
                background: `linear-gradient(90deg,transparent,${baseHex}), repeating-conic-gradient(#d6d3e0 0% 25%, #ffffff 0% 50%) 0 0 / 12px 12px`,
              }}
            />
            <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-slate-400">
              {Math.round(alpha * 100)}%
            </span>
          </label>
        </div>
      </div>

      {(customs.length > 0 || recents.length > 0) && (
        <div className="space-y-2">
          {customs.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-medium text-violet-900/70">Favoritos</p>
              <div className="flex flex-wrap gap-1.5">
                {customs.map((swatch) => {
                  const active = currentHex === swatch.toLowerCase()
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label="Color favorito"
                      aria-pressed={active}
                      onClick={() => pick(swatch)}
                      onContextMenu={(event) => {
                        event.preventDefault()
                        saveCustomColors(customs.filter((item) => item.toLowerCase() !== swatch.toLowerCase()))
                      }}
                      className={`h-8 w-8 rounded-full border transition hover:scale-110 ${
                        active ? 'border-accent ring-2 ring-accent/50' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  )
                })}
              </div>
              <p className="mt-1 text-[10px] text-[#9b8ab0]">Tocá para usar · mantené presionado para quitar</p>
            </div>
          )}
          {recents.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-medium text-violet-900/70">Recientes</p>
              <div className="flex flex-wrap gap-1.5">
                {recents.map((swatch) => {
                  const active = currentHex === swatch.toLowerCase()
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label="Color reciente"
                      aria-pressed={active}
                      onClick={() => pick(swatch)}
                      className={`h-8 w-8 rounded-full border transition hover:scale-110 ${
                        active ? 'border-accent ring-2 ring-accent/50' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Los input[type=color] solo aceptan #rrggbb. */
function toHex6(value: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const [, r, g, b] = value
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return '#000000'
}
