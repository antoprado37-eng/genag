import type { LucideIcon } from 'lucide-react'
import { Image, Images, Layers, LayoutTemplate, Shapes, Sparkles, Sticker, Type } from 'lucide-react'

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
}

export default function ToolRail({ tool, onChange }: Props) {
  return (
    <nav aria-label="Herramientas" className="flex shrink-0 gap-1 overflow-x-auto border-line bg-[#241233] p-2 shadow-[inset_-1px_0_0_rgba(255,255,255,0.06)] max-md:hidden md:w-[88px] md:flex-col md:border-r">
      {TOOLS.map(({ id, label, icon: Icon }) => {
        const active = id === tool
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={active}
            className={`flex shrink-0 items-center gap-2 rounded-2xl px-2 py-2 text-[11px] transition md:flex-col md:gap-1 ${
              active
                ? 'bg-gradient-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/30'
                : 'text-slate-500 hover:bg-surface-2/60 hover:text-slate-300'
            }`}
          >
            <Icon size={18} strokeWidth={1.8} />
            {label}
          </button>
        )
      })}
    </nav>
  )
}
