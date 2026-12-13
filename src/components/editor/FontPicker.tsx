import { useEffect, useState } from 'react'
import { cargarLetra, LETRAS } from '../../lib/letras'

const PASO = 30

export default function FontPicker({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const [aviso, setAviso] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [cantidad, setCantidad] = useState(PASO)

  const buscado = busqueda.trim().toLowerCase()
  const lista = LETRAS.filter((font) => font.label.toLowerCase().includes(buscado))
  const visibles = lista.slice(0, cantidad)
  const claves = visibles.map((font) => font.value).join('|')

  // Solo se descargan las letras que se están mostrando.
  useEffect(() => {
    for (const nombre of claves.split('|')) {
      if (nombre) void cargarLetra(nombre).catch(() => {})
    }
  }, [claves])

  return (
    <div>
      <input
        type="search"
        value={busqueda}
        onChange={(event) => {
          setBusqueda(event.target.value)
          setCantidad(PASO)
        }}
        placeholder="Buscar letra…"
        aria-label="Buscar letra"
        className="mb-2 w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
      />
      <p className="mb-1 text-[11px] text-[#7d6b91]">{lista.length} letras</p>
      <div className="max-h-64 overflow-y-auto rounded-xl border border-line bg-surface-2/50 p-2">
        {visibles.map((font) => (
          <button
            key={font.value}
            type="button"
            aria-pressed={font.value === value}
            onClick={() => {
              setAviso('')
              void cargarLetra(font.value).then(
                () => onChange(font.value),
                () => setAviso('No se pudo descargar. Revisá tu conexión.'),
              )
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-base text-violet-950 transition ${
              font.value === value ? 'bg-accent/20 font-semibold' : 'hover:bg-surface-2'
            }`}
          >
            <span className="truncate" style={{ fontFamily: font.value }}>
              {font.label}
            </span>
          </button>
        ))}
        {lista.length > cantidad && (
          <button
            type="button"
            onClick={() => setCantidad(cantidad + PASO)}
            className="w-full py-2 text-xs font-medium text-accent"
          >
            Ver más
          </button>
        )}
      </div>
      {aviso && (
        <p role="status" className="mt-1 text-xs text-rose-500">
          {aviso}
        </p>
      )}
    </div>
  )
}
