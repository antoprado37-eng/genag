import datos from './catalogo-letras.json'
import { FONTS } from './document/factory'

export type Letra = { label: string; value: string }

type Remota = { id: string; weight: number; style: string }
const remotas = new Map<string, Remota>()

const catalogo: Letra[] = []
for (const [label, id, weight, , style] of datos as Array<
  [string, string, number, number, string]
>) {
  remotas.set(label, { id, weight, style })
  catalogo.push({ label, value: `'${label}', sans-serif` })
}

const yaIncluidas = new Set(FONTS.map((font) => font.label.toLowerCase()))
export const LETRAS: Letra[] = [
  ...FONTS,
  ...catalogo.filter((font) => !yaIncluidas.has(font.label.toLowerCase())),
]

const cargas = new Map<string, Promise<void>>()

/** Descarga la letra (si hace falta) para que el lienzo pueda dibujarla. */
export function cargarLetra(value: string): Promise<void> {
  const nombre = (value.split(',')[0] ?? '').replace(/['"]/g, '').trim()
  const remota = remotas.get(nombre)
  if (!remota) return document.fonts.load(`16px ${value}`).then(() => {})

  let carga = cargas.get(nombre)
  if (!carga) {
    const { id, weight, style } = remota
    const url = `https://cdn.jsdelivr.net/npm/@fontsource/${id}@5/files/${id}-latin-${weight}-${style}.woff2`
    const face = new FontFace(nombre, `url(${url})`)
    carga = face.load().then(
      () => {
        document.fonts.add(face)
      },
      (error) => {
        cargas.delete(nombre)
        throw error
      },
    )
    cargas.set(nombre, carga)
  }
  return carga
}
