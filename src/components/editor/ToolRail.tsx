import type { LucideIcon } from 'lucide-react'
import { Image, Images, Layers, LayoutGrid, LayoutTemplate, Shapes, Sparkles, Sticker, Type } from 'lucide-react'

export type Tool = 'plantillas' | 'texto' | 'elementos' | 'fotos' | 'fondos' | 'marcos' | 'stickers' | 'capas'

export const TOOLS: Array<{ id: Tool; label: string; icon: LucideIcon }> = [
  { id: 'plantillas', label: 'Plantillas', icon: LayoutTemplate },
  { id: 'texto', label: 'Texto', icon: Type },
  { id: 'elementos', label: 'Elementos', icon: Shapes },
  { id: 'fotos', label: 'Fotos', icon: Image },
  { id: 'fondos', label: 'Fondos', icon: Images },
  { id: 'marcos', label: 'Marcos', icon: Sparkles },
  { id: 'stickers', label: 'Stickers', icon: Sticker },
  { id: 'capas', label: 'Capas', icon: Layers },
]

type Props = {
  tool: Tool
  onChange: (tool: Tool) => void
  /** Herramienta con catálogo flotante abierto (para marcarla activa). */
  openTool?: Tool | null
  /** Cantidad de páginas + estado del administrador compacto. */
  pagesCount?: number
  pagesOpen?: boolean
  onTogglePages?: () => void
}

export default function ToolRail({ onChange, openTool, pagesCount, pagesOpen = false, onTogglePages }: Props) {
  return (
    <nav aria-label="Herramientas" className="flex w-[88px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-line bg-white p-2.5">
      {TOOLS.map(({ id, label, icon: Icon }) => {
        const active = openTool === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={active}
            className={`flex shrink-0 flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] transition ${
              active
                ? 'bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-[0_8px_24px_-9px_rgba(192,75,255,.8)] ring-1 ring-white/15'
                : 'text-violet-800 hover:bg-violet-50 hover:text-violet-950'
            }`}
          >
            <Icon size={18} strokeWidth={1.8} />
            {label}
          </button>
        )
      })}
      {onTogglePages && (
        <>
          <span className="mx-auto my-1 h-px w-10 bg-line" aria-hidden />
          <button
            type="button"
            onClick={onTogglePages}
            aria-pressed={pagesOpen}
            className={`flex shrink-0 flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] transition ${
              pagesOpen
                ? 'bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-[0_8px_24px_-9px_rgba(192,75,255,.8)] ring-1 ring-white/15'
                : 'text-violet-800 hover:bg-violet-50 hover:text-violet-950'
            }`}
          >
            <LayoutGrid size={18} strokeWidth={1.8} />
            Páginas{pagesCount !== undefined ? ` (${pagesCount})` : ''}
          </button>
        </>
      )}
    </nav>
  )
}
