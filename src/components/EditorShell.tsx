import {
  ArrowLeft,
  Download,
  LayoutTemplate,
  Maximize2,
  Redo2,
  Shapes,
  Sparkles,
  Type,
  Undo2,
  Upload,
} from 'lucide-react'
import { fitInBox, type Preset } from '../lib/formats'

type Props = {
  preset: Preset
  onExit: () => void
}

const TOOLS = [
  { label: 'Plantillas', icon: LayoutTemplate, active: true },
  { label: 'Texto', icon: Type, active: false },
  { label: 'Elementos', icon: Shapes, active: false },
  { label: 'Subir', icon: Upload, active: false },
  { label: 'IA', icon: Sparkles, active: false },
]

export default function EditorShell({ preset, onExit }: Props) {
  const page = fitInBox(preset, 620, 430)

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 md:px-4">
        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-400 hover:bg-surface-2 hover:text-slate-200"
        >
          <ArrowLeft size={16} /> <span className="hidden sm:inline">Inicio</span>
        </button>

        <div className="mx-1 hidden h-6 w-px bg-line sm:block" />

        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-slate-200">{preset.label}</div>
          <div className="text-[11px] text-slate-500">
            {preset.width} × {preset.height} px · borrador
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            disabled
            title="Deshacer"
            className="rounded-lg p-2 text-slate-600 disabled:cursor-not-allowed"
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            disabled
            title="Rehacer"
            className="rounded-lg p-2 text-slate-600 disabled:cursor-not-allowed"
          >
            <Redo2 size={16} />
          </button>
          <button
            type="button"
            disabled
            title="Disponible en la etapa 1"
            className="ml-1 flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white opacity-50"
          >
            <Download size={15} />
            <span className="hidden sm:inline">Descargar</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-line bg-surface p-2 max-md:w-full max-md:border-b md:w-[76px] md:flex-col md:border-r">
          {TOOLS.map(({ label, icon: Icon, active }) => (
            <button
              key={label}
              type="button"
              className={`flex shrink-0 items-center gap-2 rounded-xl px-2 py-2 text-[11px] transition md:flex-col md:gap-1 ${
                active
                  ? 'bg-surface-2 text-white'
                  : 'text-slate-500 hover:bg-surface-2/60 hover:text-slate-300'
              }`}
            >
              <Icon size={18} strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </nav>

        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="scroll-thin flex flex-1 items-center justify-center overflow-auto bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.07)_1px,transparent_0)] bg-[size:18px_18px] p-6">
            <div
              className="relative shrink-0 rounded-[2px] bg-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8)]"
              style={{ width: page.width, height: page.height }}
            >
              <div className="absolute inset-4 rounded-[2px] border border-dashed border-slate-300" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-accent/20 to-accent-2/20" />
                <p className="text-sm font-medium text-slate-400">
                  Lienzo vacío · {preset.width} × {preset.height}
                </p>
                <p className="max-w-[46ch] text-xs text-slate-400">
                  Etapa 0: la base está lista. En la Etapa 1 se conecta el lienzo real con Fabric.js
                  (mover, texto, formas, capas y exportar).
                </p>
              </div>
            </div>
          </div>

          <div className="flex h-9 shrink-0 items-center justify-between border-t border-line bg-surface px-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <Maximize2 size={12} /> Ajustar a pantalla
            </span>
            <span>100 %</span>
          </div>
        </div>

        <aside className="hidden w-64 shrink-0 border-l border-line bg-surface p-4 lg:block">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Propiedades
          </h2>
          <div className="mt-3 rounded-lg border border-line bg-surface-2/50 px-3 py-2.5 text-xs text-slate-400">
            No hay nada seleccionado.
          </div>
          <dl className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Ancho</dt>
              <dd className="text-slate-300">{preset.width} px</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Alto</dt>
              <dd className="text-slate-300">{preset.height} px</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Tipo</dt>
              <dd className="text-slate-300">{preset.group}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  )
}
