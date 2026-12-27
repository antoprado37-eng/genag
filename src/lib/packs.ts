import { useEffect, useState } from 'react'

export type PackItem = {
  url: string
  name: string
  folder: string
  pack?: string
  search: string
  /** Medidas reales del encabezado del archivo (scripts/dimensiones-packs.mjs). */
  width?: number
  height?: number
  /** PNG con canal alfa o chunk tRNS (fondo transparente). */
  alpha?: boolean
  /** Etapa 6A: color promedio [r,g,b] medido a 96px (scripts/analizar-assets.js). */
  avg?: [number, number, number]
  /** Etapa 6A: caja del sujeto visible [x0,y0,x1,y1] como fracción del lienzo. */
  bbox?: [number, number, number, number]
}

/** Saca las tildes para buscar "gato" aunque el archivo diga "gáto". */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * Términos de búsqueda con singular: "corazones" también encuentra
 * "corazon_001", y "animales" encuentra "animal".
 */
export function searchTerms(query: string): string[] {
  const needle = foldText(query.trim())
  if (!needle) return []
  const terms = new Set([needle])
  if (needle.endsWith('es') && needle.length > 3) terms.add(needle.slice(0, -2))
  if (needle.endsWith('s') && needle.length > 2) terms.add(needle.slice(0, -1))
  return [...terms]
}

export function matchesTerms(search: string, terms: string[]): boolean {
  if (terms.length === 0) return true
  const haystack = foldText(search)
  return terms.some((term) => haystack.includes(term))
}

/** "gamer-fondos" -> "Gamer fondos" para mostrar en botones. */
export function packLabel(pack: string): string {
  const clean = pack.replace(/[-_]+/g, ' ').trim()
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

/** Tema = subcarpeta del pack ("01_Fuego_y_lava" -> "Fuego y lava"). */
export function themeOf(item: PackItem): string {
  const parts = item.url.split('/').filter(Boolean)
  const packsIndex = parts.indexOf('packs')
  if (packsIndex < 0) return 'Biblioteca'
  const slug = parts[packsIndex + 2] ?? ''
  const segment = parts[packsIndex + 3]
  const raw = segment && segment.toLowerCase() !== 'png' ? segment : slug
  const clean = raw.replace(/^\d+[_-]+/, '').replace(/[_-]+/g, ' ').trim()
  return clean ? packLabel(clean) : 'General'
}

/**
 * Nombre visible para la biblioteca. Los packs numerados o con nombres
 * repetidos reciben el tema y su número real, sin inventar qué representa
 * una ilustración que no tiene descripción propia.
 */
export function friendlyPackItemName(item: PackItem): string {
  const clean = (value: string) =>
    value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  const titleCase = (value: string) =>
    clean(value).replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase('es'))
  const name = clean(item.name)
  const pack = clean(item.pack ?? '')
  const foldedName = foldText(name)
  const foldedPack = foldText(pack)
  const suffix = foldedName.startsWith(foldedPack + ' ')
    ? foldedName.slice(foldedPack.length).trim()
    : ''
  const generic = !name || foldedName === foldedPack ||
    foldedName === 'original' || foldedName === 'coquette' ||
    /^\d+$/.test(suffix)

  const file = item.url.split('/').pop()?.replace(/\.[^.]+$/, '') ?? ''
  const number = file.match(/(?:^|[_-])(\d{1,4})(?:[_-]|$)/)?.[1] ??
    name.match(/\b(\d{1,4})\b/)?.[1]
  const theme = themeOf(item)

  if (/^f\d{2,4}\s+(borde|mascara)$/i.test(name)) {
    const match = name.match(/^f(\d{2,4})\s+(borde|mascara)$/i)!
    return \`\${theme} · Marco \${match[1]} · \${match[2] === 'borde' ? 'Borde' : 'Máscara'}\`
  }
  if (generic || /^\d{1,4}\s+original$/i.test(name)) {
    const kind = item.folder === 'Fondos' ? 'Diseño' : 'Elemento'
    return number ? \`\${theme} · \${kind} \${number.padStart(3, '0')}\` : \`\${theme} · \${kind}\`
  }
  return titleCase(name)
}

/** Fondos agrupados por color según las palabras de su nombre/carpeta. */') + '\\s+\\d+
export const COLOR_FILTERS: Array<{ label: string; words: string[] }> = [
  { label: 'Rosa', words: ['rosa', 'coquette', 'kawaii', 'corazon', 'pastel', 'ballet', 'lazo', 'flores'] },
  { label: 'Neon', words: ['neon', 'neón', 'gamer', 'cyber', 'laser', 'led', 'futurista'] },
  { label: 'Fuego', words: ['fuego', 'lava', 'llama', 'rojo', 'infierno'] },
  { label: 'Hielo', words: ['hielo', 'cristal', 'invierno', 'azul', 'nieve', 'agua'] },
  { label: 'Dorado', words: ['dorado', 'dorada', 'lujo', 'gold', 'oro'] },
  { label: 'Verde', words: ['verde', 'bosque', 'naturaleza', 'selva', 'jungla'] },
  { label: 'Oscuro', words: ['oscuro', 'negro', 'black', 'noche', 'sombra'] },
  { label: 'Claro', words: ['blanco', 'claro', 'delicado', 'suave', 'crema'] },
]

export function colorMatches(item: PackItem, label: string): boolean {
  if (label === 'Todos') return true
  const group = COLOR_FILTERS.find((entry) => entry.label === label)
  if (!group) return true
  const haystack = foldText(item.search)
  return group.words.some((word) => haystack.includes(foldText(word)))
}

let cache: Promise<PackItem[]> | null = null

/** Baja el índice de packs (2.800+ archivos) una sola vez por sesión. */
export function loadPackItems(): Promise<PackItem[]> {
  cache ??= fetch(`${import.meta.env.BASE_URL}packs-manifest.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`No se pudo cargar el índice (${response.status})`)
      return response.json() as Promise<PackItem[]>
    })
    .then((items) =>
      items.map((item) => ({ ...item, url: `${import.meta.env.BASE_URL}${item.url}` })),
    )
    .catch(() => [])
  return cache
}

/** Items de los packs GENAG, listos para sumar a la Biblioteca. */
export function usePackItems(): PackItem[] {
  const [items, setItems] = useState<PackItem[]>([])

  useEffect(() => {
    let alive = true
    loadPackItems()
      .then((loaded) => {
        if (alive) setItems(loaded)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return items
}
).test(foldedName)

  const file = item.url.split('/').pop()?.replace(/\.[^.]+$/, '') ?? ''
  const number = file.match(/(?:^|[_-])(\d{1,4})(?:[_-]|$)/)?.[1] ??
    name.match(/\b(\d{1,4})\b/)?.[1]
  const theme = themeOf(item)

  if (/^f\d{2,4}\s+(borde|mascara)$/i.test(name)) {
    const match = name.match(/^f(\d{2,4})\s+(borde|mascara)$/i)!
    return `${theme} · Marco ${match[1]} · ${match[2] === 'borde' ? 'Borde' : 'Máscara'}`
  }
  if (generic || /^\d{1,4}\s+original$/i.test(name)) {
    const kind = item.folder === 'Fondos' ? 'Diseño' : 'Elemento'
    return number ? `${theme} · ${kind} ${number.padStart(3, '0')}` : `${theme} · ${kind}`
  }
  return titleCase(name)
}

/** Fondos agrupados por color según las palabras de su nombre/carpeta. */
export const COLOR_FILTERS: Array<{ label: string; words: string[] }> = [
  { label: 'Rosa', words: ['rosa', 'coquette', 'kawaii', 'corazon', 'pastel', 'ballet', 'lazo', 'flores'] },
  { label: 'Neon', words: ['neon', 'neón', 'gamer', 'cyber', 'laser', 'led', 'futurista'] },
  { label: 'Fuego', words: ['fuego', 'lava', 'llama', 'rojo', 'infierno'] },
  { label: 'Hielo', words: ['hielo', 'cristal', 'invierno', 'azul', 'nieve', 'agua'] },
  { label: 'Dorado', words: ['dorado', 'dorada', 'lujo', 'gold', 'oro'] },
  { label: 'Verde', words: ['verde', 'bosque', 'naturaleza', 'selva', 'jungla'] },
  { label: 'Oscuro', words: ['oscuro', 'negro', 'black', 'noche', 'sombra'] },
  { label: 'Claro', words: ['blanco', 'claro', 'delicado', 'suave', 'crema'] },
]

export function colorMatches(item: PackItem, label: string): boolean {
  if (label === 'Todos') return true
  const group = COLOR_FILTERS.find((entry) => entry.label === label)
  if (!group) return true
  const haystack = foldText(item.search)
  return group.words.some((word) => haystack.includes(foldText(word)))
}

let cache: Promise<PackItem[]> | null = null

/** Baja el índice de packs (2.800+ archivos) una sola vez por sesión. */
export function loadPackItems(): Promise<PackItem[]> {
  cache ??= fetch(`${import.meta.env.BASE_URL}packs-manifest.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`No se pudo cargar el índice (${response.status})`)
      return response.json() as Promise<PackItem[]>
    })
    .then((items) =>
      items.map((item) => ({ ...item, url: `${import.meta.env.BASE_URL}${item.url}` })),
    )
    .catch(() => [])
  return cache
}

/** Items de los packs GENAG, listos para sumar a la Biblioteca. */
export function usePackItems(): PackItem[] {
  const [items, setItems] = useState<PackItem[]>([])

  useEffect(() => {
    let alive = true
    loadPackItems()
      .then((loaded) => {
        if (alive) setItems(loaded)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return items
}
