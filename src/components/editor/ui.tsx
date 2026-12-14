import { useEffect, useState, type ReactNode } from 'react'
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
      <span className="text-xs text-violet-900/60">{label}</span>
      {children}
    </label>
  )
}

const inputClass =
  'w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none'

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
        <span className="text-xs text-violet-900/60">{label}</span>
        <span className="text-xs text-violet-900">{format ? format(value) : value}</span>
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
]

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
        <span className="text-xs text-violet-900/60">{label}</span>
        <span className="font-mono text-[10px] uppercase text-[#7d6b91]">{value}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="color"
          value={toHex6(value)}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-10 cursor-pointer rounded-md border border-line bg-surface-2 p-0.5"
          aria-label={label}
        />
        {canPick && (
          <button
            type="button"
            aria-label={`Cuentagotas de ${label}`}
            title="Cuentagotas: tocá un color de la pantalla"
            onClick={() => void pickFromScreen()}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2 text-xs text-violet-900 transition hover:border-accent/60 hover:text-violet-950"
          >
            <Pipette size={14} /> Cuentagotas
          </button>
        )}
        <div className="mt-2 grid grid-cols-8 gap-1">
          {SWATCH_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              title={color}
              aria-label={`Color ${color}`}
              onClick={() => onChange(color)}
              className="h-6 w-full rounded-md border border-black/10 transition hover:scale-110"
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-violet-900/60">Mis colores</span>
          {customs.map((color) => (
            <button
              key={color}
              type="button"
              title={`${color} · Shift+clic borra`}
              aria-label={`Color guardado ${color}`}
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
            className="flex h-6 items-center gap-1 rounded-full border border-dashed border-line px-2 text-[11px] text-violet-900 transition hover:border-accent/60 disabled:cursor-not-allowed disabled:opacity-40"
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
          ? 'border-accent/60 bg-accent/25 text-violet-950'
          : 'border-line bg-surface-2 text-violet-900/60 hover:text-violet-950'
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
          ? 'border-accent/60 bg-accent/25 text-violet-950'
          : 'border-line bg-surface-2 text-violet-900/60 hover:text-violet-950'
      }`}
    >
      {children}
    </button>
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
