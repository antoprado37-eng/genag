import { useState } from 'react'
import {
  ArrowRight,
  FolderOpen,
  Home as HomeIcon,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
  User,
} from 'lucide-react'
import { DEFAULT_PRESET, PRESETS, fitInBox, type Preset } from '../lib/formats'

type Props = {
  onPick: (preset: Preset) => void
}

const RAIL = [
  { label: 'Inicio', icon: HomeIcon, active: true },
  { label: 'Plantillas', icon: LayoutTemplate, active: false },
  { label: 'Proyectos', icon: FolderOpen, active: false },
  { label: 'IA', icon: Sparkles, active: false },
]

const GROUPS = ['Redes', 'Impresión', 'Video'] as const

export default function Home({ onPick }: Props) {
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('Redes')
  const visible = PRESETS.filter((p) => p.group === group)

  return (
    <div className="flex h-full">
      <aside className="hidden w-[76px] shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-3 md:flex">
        <div className="mb-2 h-9 w-9 rounded-xl bg-gradient-to-br from-accent to-accent-2" />
        {RAIL.map(({ label, icon: Icon, active }) => (
          <button
            key={label}
            type="button"
            className={`flex w-[60px] flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] transition ${
              active
                ? 'bg-surface-2 text-white'
                : 'text-slate-500 hover:bg-surface-2/60 hover:text-slate-300'
            }`}
          >
            <Icon size={19} strokeWidth={1.8} />
            {label}
          </button>
        ))}
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4 md:px-6">
          <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-accent to-accent-2 md:hidden" />
          <nav className="hidden items-center gap-1 md:flex">
            <span className="rounded-lg bg-surface-2 px-3 py-1.5 text-sm text-white">Inicio</span>
            <span className="rounded-lg px-3 py-1.5 text-sm text-slate-400">Plantillas</span>
            <span className="rounded-lg px-3 py-1.5 text-sm text-slate-400">Proyectos</span>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <label className="hidden items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 sm:flex">
              <Search size={15} className="text-slate-500" />
              <input
                readOnly
                placeholder="Buscar plantillas…"
                className="w-40 bg-transparent text-sm text-slate-300 placeholder:text-slate-600 focus:outline-none lg:w-56"
              />
            </label>
            <button
              type="button"
              title="Cuenta"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-slate-400 hover:text-slate-200"
            >
              <User size={17} />
            </button>
          </div>
        </header>

        <div className="scroll-thin flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6 md:py-10">
            <h1 className="text-2xl font-semibold tracking-tight text-white md:text-3xl">
              ¿Qué vas a crear hoy?
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Flyers, menús, invitaciones y publicaciones. Todo desde el celular.
            </p>

            <div className="mt-6 flex flex-wrap gap-1.5">
              {GROUPS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroup(g)}
                  className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                    g === group
                      ? 'bg-white text-slate-900'
                      : 'bg-surface-2 text-slate-300 hover:bg-surface-2/70'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {visible.map((preset) => (
                <PresetCard key={preset.id} preset={preset} onPick={onPick} />
              ))}
            </div>

            <section className="mt-10">
              <div className="flex items-end justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-white">Tus proyectos</h2>
                  <p className="text-xs text-slate-500">Todavía no hay nada guardado.</p>
                </div>
                <button
                  type="button"
                  onClick={() => onPick(DEFAULT_PRESET)}
                  className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent/90"
                >
                  <Plus size={16} /> Nuevo diseño
                </button>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <button
                  type="button"
                  onClick={() => onPick(DEFAULT_PRESET)}
                  className="group flex h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-slate-500 transition hover:border-accent/60 hover:text-slate-300"
                >
                  <Plus size={22} />
                  <span className="text-sm">Crear diseño en blanco</span>
                </button>
                <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface/50 px-6 text-center text-sm text-slate-600">
                  <FolderOpen size={22} />
                  Tus diseños guardados van a aparecer acá.
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}

function PresetCard({ preset, onPick }: { preset: Preset; onPick: (p: Preset) => void }) {
  const thumb = fitInBox(preset, 66, 78)

  return (
    <button
      type="button"
      onClick={() => onPick(preset)}
      className="group flex flex-col gap-2 text-left"
    >
      <div className="relative flex h-28 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface-2 transition group-hover:border-accent/60 group-hover:bg-surface">
        <div
          className="rounded-[3px] bg-gradient-to-br from-accent/30 to-accent-2/20 ring-1 ring-white/10 transition group-hover:from-accent/40"
          style={{ width: thumb.width, height: thumb.height }}
        />
        <span className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-slate-900 opacity-0 transition group-hover:opacity-100">
          <ArrowRight size={13} />
        </span>
      </div>
      <div>
        <div className="text-sm font-medium text-slate-200">{preset.label}</div>
        <div className="text-xs text-slate-500">{preset.hint}</div>
      </div>
    </button>
  )
}
