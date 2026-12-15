import { PRESETS } from '../formats'
import { MOTION_PRESETS } from '../editor/motion'
import {
  loadPackItems,
  matchesTerms,
  searchTerms,
  themeOf,
  type PackItem,
} from '../packs'

/**
 * GENA AI — contexto que se le da al modelo.
 *
 * Regla de oro: el modelo solo puede elegir entre assets y opciones de
 * estas listas. Nunca inventa URLs: el planner pasa `allowedAssets`
 * (las URLs de esta lista) a `compileDesign` como whitelist dura.
 */

export type PlannerAsset = {
  url: string
  name: string
  folder: string
  pack?: string
  theme: string
}

export type PlannerContextData = {
  presetId: string
  presetLabel: string
  presetWidth: number
  presetHeight: number
  assets: PlannerAsset[]
  animationIds: string[]
  fontRoles: Array<{ role: string; font: string }>
}

const FONT_ROLES = [
  { role: 'display', font: 'Anton (títulos fuertes)' },
  { role: 'sans', font: 'Montserrat (general)' },
  { role: 'serif', font: 'Georgia (elegante)' },
  { role: 'mono', font: 'Courier New (listados/enfoque técnico)' },
]

const DEFAULT_MAX_ASSETS = 30

function relativeUrl(url: string): string {
  let key = url
  if (key.startsWith('./')) key = key.slice(2)
  if (key.startsWith('/')) key = key.slice(1)
  return key
}

export function toPlannerAsset(item: PackItem): PlannerAsset {
  return {
    url: relativeUrl(item.url),
    name: item.name,
    folder: item.folder,
    pack: item.pack,
    theme: themeOf(item),
  }
}

/** URLs autorizadas para `compileDesign` a partir del contexto. */
export function allowedAssetSet(context: PlannerContextData): Set<string> {
  return new Set(context.assets.map((asset) => asset.url))
}

export type BuildContextOptions = {
  query?: string
  presetId?: string
  maxAssets?: number
  loadItems?: () => Promise<PackItem[]>
}

/**
 * Arma el contexto: preset (el pedido manda; si no calza, publicación de
 * Instagram) y los assets más relevantes para la consulta del usuario
 * (misma búsqueda tolerante que usa el panel: acentos y plurales).
 */
export async function buildPlannerContext(
  options: BuildContextOptions = {},
): Promise<PlannerContextData> {
  const preset =
    PRESETS.find((entry) => entry.id === options.presetId) ?? PRESETS[0]!
  const maxAssets = Math.min(60, Math.max(1, options.maxAssets ?? DEFAULT_MAX_ASSETS))
  const load = options.loadItems ?? loadPackItems
  const items = await load().catch(() => [] as PackItem[])

  const terms = searchTerms(options.query ?? '')
  const filtered =
    terms.length > 0
      ? items.filter((item) => matchesTerms(item.search, terms))
      : items
  const pool = filtered.length > 0 ? filtered : items

  return {
    presetId: preset.id,
    presetLabel: preset.label,
    presetWidth: preset.width,
    presetHeight: preset.height,
    assets: pool.slice(0, maxAssets).map(toPlannerAsset),
    animationIds: MOTION_PRESETS.map((presetEntry) => presetEntry.id),
    fontRoles: FONT_ROLES,
  }
}
