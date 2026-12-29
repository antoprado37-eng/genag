import { ArrowLeft, Check } from 'lucide-react'
import { TextOptions } from './InsertPanel'

type Props = {
  onClose: () => void
}

/**
 * Pantalla independiente de Texto (rediseño de herramientas).
 * El lienzo principal conserva su tamaño: esta pantalla se superpone
 * a pantalla completa y vuelve al editor con «Listo».
 */
export default function TextScreen({ onClose }: Props) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#efe9fa]"
      role="dialog"
      aria-modal="true"
      aria-label="Texto"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-white/90 px-3 py-3 backdrop-blur md:px-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Volver al editor"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-violet-900 transition hover:border-accent/60"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-serif text-lg font-semibold text-violet-950">Texto</h2>
          <p className="truncate text-[11px] text-violet-900/55">
            Agregá o editá textos sin achicar el lienzo
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-accent to-accent-2 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-accent/25 transition hover:opacity-95"
        >
          <Check size={16} /> Listo
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-3 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-4">
          <TextOptions />
        </div>
      </div>
    </div>
  )
}
