import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Brush,
  Circle,
  Diamond,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Eraser,
  Frame,
  Heart,
  ImagePlus,
  Minus,
  QrCode,
  RectangleHorizontal,
  Square,
  Star,
  Table,
  TrendingUp,
  Trash2,
  Triangle,
} from 'lucide-react'
import { SVG_ELEMENTOS } from '../../lib/assets/elementos-svg'
import {
  COLOR_FILTERS,
  colorMatches,
  friendlyPackItemName,
  matchesTerms,
  searchTerms,
  themeOf,
  usePackItems,
  type PackItem,
} from '../../lib/packs'
import { coverCropFor, parseSvgSize, prepareImage } from '../../lib/assets/image'
import { makeQrImage } from '../../lib/assets/qr'
import { createEllipseNode, createDiamondNode, createHeartNode, createImageNode, createId, createChartNode, createRectNode, createStarNode, createSvgNode, createTableNode, createTextNode, createTriangleNode, cloneNode, nodeLabel } from '../../lib/document/factory'
import type { DesignDocument, GroupNode, Page, SceneNode } from '../../lib/document/schema'
import { TEMPLATES, TEMPLATE_CATEGORIES, type TemplateCategory } from '../../lib/templates'
import { previewOf } from '../../lib/preview'
import { PreviewThumb } from '../PreviewThumb'
import { useEditorStore } from '../../lib/editor/store'
import type { CanvasEngine } from '../../lib/editor/engine'
import { deleteAsset, listAssets, listCustomTemplates, loadBrandKit, saveAsset, saveBrandKit, saveVideoAsset, type BrandKit, type CustomTemplate, type StoredAsset } from '../../lib/storage/local'
import { ChipButton, SectionTitle } from './ui'
import type { Tool } from './ToolRail'

type Props = {
  tool: Tool
  engineRef: RefObject<CanvasEngine | null>
  /** Celular: el catálogo solo se muestra cuando está abierto (flotante). */
  mobileOpen?: boolean
}

const TEXT_KINDS = [
  { id: 'titulo', label: 'Título', sample: 'Título', size: 0.09, weight: 700 as const },
  { id: 'subtitulo', label: 'Subtítulo', sample: 'Subtítulo', size: 0.055, weight: 700 as const },
  { id: 'cuerpo', label: 'Cuerpo', sample: 'Texto de párrafo', size: 0.032, weight: 400 as const },
]

export default function InsertPanel({ tool, engineRef, mobileOpen = false }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)

  // Al cambiar de categoría, el panel vuelve arriba: los primeros
  // resultados se ven enseguida, sin scrollear hasta abajo.
  useEffect(() => {
    const panel = panelRef.current
    if (panel) panel.scrollTo({ top: 0, left: 0 })
  }, [tool])

  return (
    <div
      ref={panelRef}
      data-insert-panel
      className={`flex shrink-0 gap-4 overflow-x-auto border-line bg-surface p-3 max-md:fixed max-md:inset-x-2 max-md:bottom-[calc(5.25rem+env(safe-area-inset-bottom))] max-md:z-40 max-md:max-h-[42dvh] max-md:flex-col max-md:overflow-y-auto max-md:overflow-x-hidden max-md:rounded-3xl max-md:border max-md:shadow-2xl max-md:shadow-violet-950/25 md:w-[264px] md:flex-col md:overflow-y-auto md:overflow-x-hidden md:border-r ${mobileOpen ? 'max-md:flex' : 'max-md:hidden'}`}
    >
      {tool === 'plantillas' && <TemplatesPanel />}
      {tool === 'texto' && <TextOptions />}
      {tool === 'elementos' && <ShapeOptions engineRef={engineRef} />}
      {tool === 'fotos' && <UploadOptions />}
      {tool === 'fondos' && <BibliotecaPanel folder="Fondos" />}
      {tool === 'marcos' && <BibliotecaPanel folder="Marcos" />}
      {tool === 'stickers' && <StickersPanel />}
      {tool === 'capas' && <LayersOptions />}
    </div>
  )
}

/** Desliza el panel hasta dejar ese bloque (los resultados) visible arriba. */
function scrollPanelElementIntoView(target: HTMLElement | null) {
  const panel = document.querySelector('[data-insert-panel]')
  if (!panel || !target) return
  const panelRect = panel.getBoundingClientRect()
  const targetRect = target.getBoundingClientRect()
  panel.scrollTo({
    top: panel.scrollTop + (targetRect.top - panelRect.top) - 12,
    left: 0,
    behavior: 'smooth',
  })
}

/**
 * ¿La imagen seleccionada es un marco/casillero vacío listo para recibir
 * una foto? Solo ahí el fondo va adentro. Una foto normal nunca se pisa.
 */
function esMarcoParaFoto(
  node: SceneNode | undefined,
): node is Extract<SceneNode, { type: 'image' }> {
  if (!node || node.type !== 'image') return false
  if (node.clipPathData) return true
  if (node.frameShape && node.frameShape !== 'rect') return true
  // Solo el placeholder transparente 1x1 cuenta como vacío. Antes se
  // usaba "src corto" y cualquier imagen de pack (URL corta) pasaba por
  // marco vacío: un fondo común se reemplazaba al poner una foto nueva.
  return node.src.startsWith('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB')
}

/**
 * Medidas de un asset sin decodificarlo cuando el manifiesto ya las trae
 * (Etapa 2). Antes se esperaba `img.decode()` en cada elección y el
 * elemento tardaba en aparecer, sobre todo en el celular.
 */
async function medidasDe(item: PackItem): Promise<{ w: number; h: number } | null> {
  if (item.width && item.height) return { w: item.width, h: item.height }
  const img = new Image()
  img.src = item.url
  try {
    await img.decode()
  } catch {
    return null
  }
  return { w: img.naturalWidth || 100, h: img.naturalHeight || 100 }
}

/**
 * Pone un fondo a página completa detrás de todo lo demás (al fondo de
 * las capas), sin tocar la selección que había: tu imagen queda encima.
 */
function agregarFondoPagina(page: Page, src: string, natW: number, natH: number) {
  const state = useEditorStore.getState()
  const previousSelection = state.selection
  // Si ya hay un fondo de página entera (índice 0), se cambia en el
  // lugar: agregar otro atrás lo taparía el anterior y no se vería nada.
  const existing = page.nodes[0]
  if (
    existing?.type === 'image' &&
    existing.x <= 0 &&
    existing.y <= 0 &&
    existing.width >= page.width &&
    existing.height >= page.height
  ) {
    state.run({
      type: 'updateNode',
      pageId: page.id,
      nodeId: existing.id,
      patch: {
        src,
        naturalWidth: natW,
        naturalHeight: natH,
        crop: coverCropFor(page.width, page.height, natW, natH),
      },
    })
    return
  }
  const node = createImageNode(page, src, natW, natH)
  node.x = 0
  node.y = 0
  node.width = page.width
  node.height = page.height
  // Recorte cover: sin esto, un fondo vertical en página cuadrada se estira deformado.
  node.crop = coverCropFor(page.width, page.height, natW, natH)
  state.addNode(node)
  state.run({ type: 'moveNode', pageId: page.id, nodeId: node.id, toIndex: 0 })
  if (previousSelection.length > 0) state.select(previousSelection)
}

/**
 * Marcos con hueco real: el catálogo de los packs de marcos trae por marco
 * el borde (SVG) y el trazado de cada hueco de foto. Al insertar, las
 * fotos van recortadas con ese trazado y el borde encima (bloqueado,
 * para que el clic pase a la foto de abajo).
 */
type CatalogFrame = { viewW: number; viewH: number; border: string; slots: string[] }

let frameCatalogCache: Promise<CatalogFrame[]> | null = null

function loadFrameCatalog(): Promise<CatalogFrame[]> {
  frameCatalogCache ??= (async () => {
    const out: CatalogFrame[] = []
    try {
      const data = (await (
        await fetch(`${import.meta.env.BASE_URL}packs/marcos/marcos-para-fotos/catalogo.json`)
      ).json()) as {
        frames?: Array<{
          width?: number
          height?: number
          overlaySvg?: string
          slots?: Array<{ path?: string }>
        }>
      }
      for (const frame of data.frames ?? []) {
        if (!frame.overlaySvg || !frame.width || !frame.height) continue
        out.push({
          viewW: frame.width,
          viewH: frame.height,
          border: frame.overlaySvg,
          slots: (frame.slots ?? []).map((slot) => slot.path ?? '').filter(Boolean),
        })
      }
    } catch {
      // Sin catálogo: el marco entra como adorno simple.
    }
    try {
      const data = (await (
        await fetch(`${import.meta.env.BASE_URL}packs/marcos/collage-marcos/catalogo.json`)
      ).json()) as Array<{
        viewBox?: number[]
        border?: string
        maskPath?: string
      }>
      if (Array.isArray(data)) {
        for (const frame of data) {
          if (!frame.border || !frame.maskPath || !frame.viewBox) continue
          out.push({
            viewW: frame.viewBox[2] ?? 600,
            viewH: frame.viewBox[3] ?? 600,
            border: frame.border,
            slots: [frame.maskPath],
          })
        }
      }
    } catch {
      // Sin catálogo: el marco entra como adorno simple.
    }
    return out
  })()
  return frameCatalogCache
}

async function findCatalogFrame(url: string): Promise<CatalogFrame | null> {
  if (!url.includes('/packs/marcos/')) return null
  const frames = await loadFrameCatalog()
  return frames.find((frame) => url.endsWith(`/${frame.border}`)) ?? null
}

function svgPathBounds(d: string): { x: number; y: number; width: number; height: number } {
  try {
    // getBBox necesita el elemento puesto en el documento: si no, da 0.
    const NS = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('width', '0')
    svg.setAttribute('height', '0')
    svg.style.position = 'absolute'
    const path = document.createElementNS(NS, 'path')
    path.setAttribute('d', d)
    svg.appendChild(path)
    document.body.appendChild(svg)
    const box = path.getBBox()
    svg.remove()
    if (box.width > 0 && box.height > 0) {
      return { x: box.x, y: box.y, width: box.width, height: box.height }
    }
  } catch {
    // Sin medición: hueco cuadrado completo.
  }
  return { x: 0, y: 0, width: 100, height: 100 }
}

function insertCatalogFrame(page: Page, svgText: string, frame: CatalogFrame) {
  const state = useEditorStore.getState()
  const scale = Math.min((page.width * 0.7) / frame.viewW, (page.height * 0.7) / frame.viewH)
  const frameW = Math.max(1, Math.round(frame.viewW * scale))
  const frameH = Math.max(1, Math.round(frame.viewH * scale))
  const originX = Math.round((page.width - frameW) / 2)
  const originY = Math.round((page.height - frameH) / 2)
  let firstSlotId: string | null = null
  for (const pathData of frame.slots) {
    const bounds = svgPathBounds(pathData)
    const w = Math.max(1, Math.round(bounds.width * scale))
    const h = Math.max(1, Math.round(bounds.height * scale))
    const node = createImageNode(page, TRANSPARENT_PNG, w, h)
    node.x = Math.round(originX + bounds.x * scale)
    node.y = Math.round(originY + bounds.y * scale)
    node.width = w
    node.height = h
    node.clipPathData = pathData
    state.addNode(node)
    firstSlotId ??= node.id
  }
  const overlay = createSvgNode(page, svgText, frame.viewW, frame.viewH)
  overlay.x = originX
  overlay.y = originY
  overlay.width = frameW
  overlay.height = frameH
  overlay.locked = true
  state.addNode(overlay)
  if (firstSlotId) state.select([firstSlotId])
}

function BibliotecaPanel({ folder }: { folder: 'Fondos' | 'Marcos' }) {
  const doc = useEditorStore((state) => state.doc)
  const addNode = useEditorStore((state) => state.addNode)
  const [query, setQuery] = useState('')
  const [themeFilter, setThemeFilter] = useState('Todos')
  const [colorFilter, setColorFilter] = useState('Todos')
  const packItems = usePackItems()
  const resultsRef = useRef<HTMLDivElement>(null)

  const terms = searchTerms(query)
  const allItems: PackItem[] = [
    ...BIBLIOTECA_ITEMS.map((item) => ({ ...item, pack: 'Biblioteca' })),
    ...packItems,
  ]
  const inFolder = allItems.filter(
    (item) =>
      item.folder === folder &&
      !(folder === 'Marcos' && item.url.includes('/packs/') && item.url.includes('mascara')),
  )
  const themeCounts = new Map<string, number>()
  for (const item of inFolder) {
    const theme = themeOf(item)
    themeCounts.set(theme, (themeCounts.get(theme) ?? 0) + 1)
  }
  const themeOptions = [
    'Todos',
    ...[...themeCounts.keys()].sort((a, b) => a.localeCompare(b, 'es')),
  ]
  const items = inFolder.filter(
    (item) =>
      (themeFilter === 'Todos' || themeOf(item) === themeFilter) &&
      (folder !== 'Fondos' || colorMatches(item, colorFilter)) &&
      matchesTerms(item.search, terms),
  )
  const visibleItems = items.slice(0, 120)

  async function pick(item: PackItem) {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return

    if (item.url.endsWith('.svg')) {
      try {
        const text = await (await fetch(item.url)).text()
        const frame = await findCatalogFrame(item.url)
        if (frame) {
          insertCatalogFrame(page, text, frame)
          return
        }
        const size = parseSvgSize(text)
        addNode(createSvgNode(page, text, size.width, size.height))
      } catch {
        // Si no se pudo leer, se saltea.
      }
      return
    }

    const medidas = await medidasDe(item)
    if (!medidas) return
    const natW = medidas.w
    const natH = medidas.h

    if (folder === 'Fondos') {
      // Solo un marco/casillero vacío recibe el fondo adentro. Una foto
      // normal seleccionada queda intacta: el fondo va atrás de todo.
      const state = useEditorStore.getState()
      const selected =
        state.selection.length === 1
          ? page.nodes.find((node) => node.id === state.selection[0])
          : undefined
      if (esMarcoParaFoto(selected)) {
        const base = { src: item.url, naturalWidth: natW, naturalHeight: natH }
        if ((selected.frameShape && selected.frameShape !== 'rect') || (selected.radius ?? 0) > 0 || selected.clipPathData) {
          state.run({
            type: 'updateNode',
            pageId: page.id,
            nodeId: selected.id,
            patch: { ...base, crop: coverCropFor(selected.width, selected.height, natW, natH) },
          })
        } else {
          const fit = Math.min(selected.width / natW, selected.height / natH)
          const w = Math.max(1, Math.round(natW * fit))
          const h = Math.max(1, Math.round(natH * fit))
          state.run({
            type: 'updateNode',
            pageId: page.id,
            nodeId: selected.id,
            patch: {
              ...base,
              width: w,
              height: h,
              x: Math.round(selected.x + selected.width / 2 - w / 2),
              y: Math.round(selected.y + selected.height / 2 - h / 2),
              crop: { left: 0, top: 0, right: 0, bottom: 0 },
            },
          })
        }
        return
      }
      // Fondo común: llena la página pero queda atrás de tu imagen.
      agregarFondoPagina(page, item.url, natW, natH)
      return
    }

    const node = createImageNode(page, item.url, natW, natH)
    const scale = Math.min((page.width * 0.4) / node.width, (page.height * 0.4) / node.height, 1)
    node.width = Math.max(1, Math.round(node.width * scale))
    node.height = Math.max(1, Math.round(node.height * scale))
    node.x = Math.round((page.width - node.width) / 2)
    node.y = Math.round((page.height - node.height) / 2)
    addNode(node)
  }

  return (
    <section className="min-w-[220px]">
      <SectionTitle>{folder}</SectionTitle>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={`Buscar ${folder.toLowerCase()}…`}
        aria-label={`Buscar ${folder.toLowerCase()}`}
        className="mb-2 w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-slate-100 focus:border-accent focus:outline-none"
      />
      <div className="mb-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 [&>button]:shrink-0">
        {themeOptions.map((theme) => (
          <ChipButton
            key={theme}
            active={themeFilter === theme}
            onClick={() => {
              setThemeFilter(theme)
              requestAnimationFrame(() =>
                requestAnimationFrame(() => scrollPanelElementIntoView(resultsRef.current)),
              )
            }}
          >
            {theme === 'Todos'
              ? `Todos (${inFolder.length})`
              : `${theme} (${themeCounts.get(theme) ?? 0})`}
          </ChipButton>
        ))}
      </div>
      {folder === 'Fondos' && (
        <div className="mb-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 [&>button]:shrink-0">
          {['Todos', ...COLOR_FILTERS.map((color) => color.label)].map((color) => (
            <ChipButton
              key={color}
              active={colorFilter === color}
              onClick={() => {
                setColorFilter(color)
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => scrollPanelElementIntoView(resultsRef.current)),
                )
              }}
            >
              {color === 'Todos' ? 'Todos los colores' : color}
            </ChipButton>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <p className="text-[11px] text-[#7d6b91]">Sin resultados para tu búsqueda.</p>
      ) : (
        <>
          {items.length > visibleItems.length && (
            <p className="mb-2 text-[11px] text-[#7d6b91]">
              Mostrando {visibleItems.length} de {items.length}. Buscá para acotar.
            </p>
          )}
          <div ref={resultsRef} className="grid grid-cols-3 gap-2">
            {visibleItems.map((item) => (
            <button
              key={item.url}
              type="button"
              title={friendlyPackItemName(item)}
              aria-label={`Agregar ${friendlyPackItemName(item)}`}
              onClick={() => void pick(item)}
              className="overflow-hidden rounded-xl border border-line bg-surface-2/60 p-1 transition hover:border-accent/60"
            >
              <img
                src={item.url}
                alt={friendlyPackItemName(item)}
                loading="lazy"
                className="h-20 w-full rounded-lg object-cover"
              />
              <span className="block truncate pt-1 text-center text-[10px] text-slate-300">
                {friendlyPackItemName(item)}
              </span>
            </button>
            ))}
          </div>
        </>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-[#7d6b91]">
        {folder === 'Fondos'
          ? 'Tocar un fondo lo pone en toda la página (o adentro del marco seleccionado).'
          : 'Tocar un marco lo suma con su hueco listo: tocá el hueco y subí tu foto adentro.'}
      </p>
    </section>
  )
}

function StickersPanel() {
  const doc = useEditorStore((state) => state.doc)
  const addNode = useEditorStore((state) => state.addNode)

  function addSticker(symbol: string) {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    const node = createTextNode(page, symbol)
    node.fontSize = Math.round(Math.min(page.width, page.height) * 0.2)
    node.width = Math.round(node.fontSize * 1.4)
    node.height = Math.round(node.fontSize * 1.4)
    node.x = Math.round((page.width - node.width) / 2)
    node.y = Math.round((page.height - node.height) / 2)
    node.textAlign = 'center'
    node.fill = '#111827'
    addNode(node)
  }

  function addSvgElement(item: (typeof SVG_ELEMENTOS)[number]) {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    addNode(createSvgNode(page, item.svg, 100, 100))
  }

  return (
    <section className="min-w-[220px]">
      <SectionTitle>Stickers</SectionTitle>
      <div className="grid grid-cols-5 gap-1.5">
        {STICKERS.map((symbol) => (
          <button
            key={symbol}
            type="button"
            title={`Agregar ${symbol}`}
            aria-label={`Agregar ${symbol}`}
            onClick={() => addSticker(symbol)}
            className="flex h-10 items-center justify-center rounded-xl border border-line bg-surface-2/60 text-lg transition hover:border-accent/60 hover:bg-surface-2"
          >
            {symbol}
          </button>
        ))}
      </div>
      <SectionTitle>Genag SVG</SectionTitle>
      <div className="grid grid-cols-4 gap-1.5">
        {SVG_ELEMENTOS.map((item) => (
          <button
            key={item.name}
            type="button"
            title={item.name}
            aria-label={`Agregar ${item.name}`}
            onClick={() => addSvgElement(item)}
            className="overflow-hidden rounded-lg border border-line bg-surface-2/60 p-1 transition hover:border-accent/60"
          >
            <img src={item.url} alt={item.name} loading="lazy" className="h-14 w-full object-contain" />
          </button>
        ))}
      </div>
    </section>
  )
}

function TemplatesPanel() {
  const run = useEditorStore((state) => state.run)
  const setActivePage = useEditorStore((state) => state.setActivePage)
  const [customs, setCustoms] = useState<CustomTemplate[]>([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<TemplateCategory | 'Todas'>('Todas')
  const resultsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    listCustomTemplates()
      .then((list) => {
        if (alive) setCustoms(list)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  /** Suma la primera página de la plantilla como página nueva y va a ella. */
  function insertDocument(doc: DesignDocument) {
    const first = doc.pages[0]
    if (!first) return
    const state = useEditorStore.getState()
    const index = Math.min(state.activePageIndex + 1, state.doc.pages.length)
    const newPage = {
      ...first,
      id: createId('p'),
      nodes: first.nodes.map((node) => cloneNode(node, 0)),
    }
    run({ type: 'addPage', page: newPage, index })
    setActivePage(index)
  }

  const normalize = (value: string) =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const needle = normalize(query.trim())
  const matches = (text: string) => !needle || normalize(text).includes(needle)
  const filteredTemplates = TEMPLATES.filter(
    (template) =>
      (category === 'Todas' || template.category === category) &&
      matches(`${template.name} ${template.description} ${template.category}`),
  )
  const filteredCustoms = customs.filter(
    (custom) =>
      (category === 'Todas' || custom.category === category) && matches(custom.name),
  )

  return (
    <section className="min-w-[220px]">
      <SectionTitle>Plantillas</SectionTitle>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar plantillas…"
        aria-label="Buscar plantillas"
        className="mb-2 w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-slate-100 focus:border-accent focus:outline-none"
      />
      <div className="mb-3 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 [&>button]:shrink-0">
        {(['Todas', ...TEMPLATE_CATEGORIES] as const).map((item) => (
          <ChipButton
            key={item}
            active={category === item}
            onClick={() => {
              setCategory(item)
              requestAnimationFrame(() =>
                requestAnimationFrame(() => scrollPanelElementIntoView(resultsRef.current)),
              )
            }}
          >
            {item}
          </ChipButton>
        ))}
      </div>
      <div ref={resultsRef} className="grid grid-cols-2 gap-2">
        {filteredTemplates.map((template) => (
          <button
            key={template.id}
            type="button"
            title={template.name}
            aria-label={`Usar ${template.name}`}
            onClick={() => void Promise.resolve(template.build()).then(insertDocument)}
            className="genag-card flex flex-col items-center gap-1.5 overflow-hidden rounded-2xl border border-line bg-surface-2/60 p-2 transition hover:border-accent/60"
          >
            <PreviewThumb
              preview={template.preview ?? previewOf(template.build() as DesignDocument)}
              maxWidth={110}
              maxHeight={110}
            />
            <span className="w-full truncate text-center text-[11px] text-slate-300">
              {template.name}
            </span>
          </button>
        ))}
      </div>
      {filteredCustoms.length > 0 && (
        <>
          <SectionTitle>Mis plantillas</SectionTitle>
          <div className="grid grid-cols-2 gap-2">
            {filteredCustoms.map((custom) => (
              <button
                key={custom.id}
                type="button"
                title={custom.name}
                aria-label={`Usar ${custom.name}`}
                onClick={() => insertDocument(custom.doc)}
                className="genag-card flex flex-col items-center gap-1.5 overflow-hidden rounded-2xl border border-line bg-surface-2/60 p-2 transition hover:border-accent/60"
              >
                <PreviewThumb preview={previewOf(custom.doc)} maxWidth={110} maxHeight={110} />
                <span className="w-full truncate text-center text-[11px] text-slate-300">
                  {custom.name}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-[#7d6b91]">
        Tocar una plantilla la suma como página nueva, sin tocar la actual.
      </p>
    </section>
  )
}

function TextOptions() {
  const doc = useEditorStore((state) => state.doc)
  const addNode = useEditorStore((state) => state.addNode)

  function addText(kind: (typeof TEXT_KINDS)[number]) {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return

    const node = createTextNode(page, kind.sample)
    const offset = (page.nodes.length % 4) * Math.round(page.height * 0.05)
    node.fontSize = Math.round(page.width * kind.size)
    node.fontWeight = kind.weight
    node.width = Math.round(page.width * 0.8)
    node.x = Math.round((page.width - node.width) / 2)
    node.y = Math.min(Math.round(page.height * 0.2) + offset, page.height - node.fontSize * 3)
    node.height = Math.round(node.fontSize * 1.4)
    addNode(node)
  }

  return (
    <section className="min-w-[220px]">
      <SectionTitle>Agregar texto</SectionTitle>
      <div className="flex flex-col gap-2">
        {TEXT_KINDS.map((kind) => (
          <button
            key={kind.id}
            type="button"
            onClick={() => addText(kind)}
            className="rounded-xl border border-line bg-surface-2/60 px-3 py-3 text-left text-white transition hover:border-accent/60 hover:bg-surface-2"
          >
            <span
              style={{
                fontSize: kind.id === 'titulo' ? 20 : kind.id === 'subtitulo' ? 15 : 12,
                fontWeight: kind.weight,
              }}
            >
              {kind.label}
            </span>
            <span className="mt-0.5 block text-[10px] text-[#7d6b91]">
              {kind.id === 'titulo' ? 'Grande y en negrita' : kind.id === 'subtitulo' ? 'Mediano' : 'Párrafo'}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

const STICKERS = ['✦', '★', '●', '▲', '❤️', '🔥', '✅', '⚡', '💬', '📍']

const TRANSPARENT_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII='

const GENAG_ASSETS = import.meta.glob('../../assets/genag/**/*.{png,jpg,svg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

const BIBLIOTECA_ITEMS = Object.entries(GENAG_ASSETS)
  .map(([path, url]) => {
    const file = path.split('/').pop() ?? url
    const name = file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
    const folder = path.includes('/fondos/')
      ? 'Fondos'
      : path.includes('/marcos/')
        ? 'Marcos'
        : path.includes('/elementos/')
          ? 'Elementos'
          : path.includes('/recursos/')
            ? 'Recursos'
            : 'Genag'
    return { url, name, folder, search: `${path} ${name}`.toLowerCase() }
  })
  .sort((a, b) => a.name.localeCompare(b.name))

const DEFAULT_BRAND_KIT: BrandKit = {
  name: 'Mi marca',
  colors: ['#171321', '#7c3aed', '#d946ef', '#f8fafc', '#f59e0b'],
  fonts: ['Montserrat', 'Bebas Neue', 'Anton'],
  logoAssetId: null,
}

function BrandKitOptions() {
  const doc = useEditorStore((state) => state.doc)
  const selection = useEditorStore((state) => state.selection)
  const addNode = useEditorStore((state) => state.addNode)
  const patchSelection = useEditorStore((state) => state.patchSelection)
  const [kit, setKit] = useState<BrandKit>(DEFAULT_BRAND_KIT)
  const [logo, setLogo] = useState<StoredAsset | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const stored = await loadBrandKit()
        if (!active || !stored) return
        setKit(stored)
        if (stored.logoAssetId) {
          const assets = await listAssets()
          if (active) setLogo(assets.find((asset) => asset.id === stored.logoAssetId) ?? null)
        }
      } catch {
        // El kit queda disponible con sus valores iniciales si IndexedDB falla.
      }
    })()
    return () => { active = false }
  }, [])

  const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
  const selectedImage = page?.nodes.find(
    (node): node is Extract<SceneNode, { type: 'image' }> =>
      selection.includes(node.id) && node.type === 'image' && node.mediaType !== 'video',
  )

  async function saveKit() {
    try {
      await saveBrandKit(kit)
      setSaved(true)
      window.setTimeout(() => setSaved(false), 1800)
    } catch {
      setSaved(false)
    }
  }

  async function saveSelectedLogo() {
    if (!selectedImage) return
    const asset: Omit<StoredAsset, 'updatedAt'> = {
      id: createId('a'),
      name: `${kit.name || 'Mi marca'} · Logo`,
      src: selectedImage.src,
      width: selectedImage.naturalWidth,
      height: selectedImage.naturalHeight,
    }
    try {
      await saveAsset(asset)
      const stored = { ...asset, updatedAt: Date.now() }
      setLogo(stored)
      const next = { ...kit, logoAssetId: asset.id }
      setKit(next)
      await saveBrandKit(next)
    } catch {
      setLogo(null)
    }
  }

  function insertSavedLogo() {
    if (!logo || !page) return
    const node = createImageNode(page, logo.src, logo.width, logo.height)
    const scale = Math.min((page.width * 0.3) / logo.width, (page.height * 0.24) / logo.height, 1)
    node.width = Math.max(1, Math.round(logo.width * scale))
    node.height = Math.max(1, Math.round(logo.height * scale))
    node.x = Math.round((page.width - node.width) / 2)
    node.y = Math.round((page.height - node.height) / 2)
    addNode(node)
  }

  return (
    <div className="mb-4 rounded-xl border border-line bg-surface-2/70 p-3">
      <SectionTitle>Kit de marca</SectionTitle>
      <input
        value={kit.name}
        onChange={(event) => setKit({ ...kit, name: event.target.value })}
        placeholder="Nombre de tu marca"
        aria-label="Nombre del kit de marca"
        className="mb-2 w-full rounded-lg border border-line bg-surface px-2 py-2 text-sm text-slate-100"
      />
      <p className="mb-1 text-[11px] text-slate-400">Colores de tu marca</p>
      <div className="mb-3 space-y-1.5">
        {kit.colors.map((color, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              type="color"
              aria-label={`Color de marca ${index + 1}`}
              value={color}
              onChange={(event) => setKit({ ...kit, colors: kit.colors.map((value, i) => i === index ? event.target.value : value) })}
              className="h-8 w-10 cursor-pointer rounded-md border border-line bg-surface p-0.5"
            />
            <span className="flex-1 text-xs text-slate-300">{color.toUpperCase()}</span>
            <button type="button" onClick={() => patchSelection({ fill: color })} className="rounded-md border border-line px-2 py-1 text-[11px] text-slate-200 hover:border-accent">Aplicar</button>
          </div>
        ))}
      </div>
      <p className="mb-1 text-[11px] text-slate-400">Tipografías</p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {kit.fonts.map((font) => (
          <button key={font} type="button" onClick={() => patchSelection({ fontFamily: font })} className="rounded-md border border-line px-2 py-1 text-xs text-slate-200 hover:border-accent">{font}</button>
        ))}
      </div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => void saveSelectedLogo()} disabled={!selectedImage} className="rounded-lg border border-line px-2 py-1.5 text-[11px] text-slate-200 disabled:opacity-40">Guardar logo seleccionado</button>
        <button type="button" onClick={insertSavedLogo} disabled={!logo} className="rounded-lg border border-line px-2 py-1.5 text-[11px] text-slate-200 disabled:opacity-40">Insertar logo</button>
      </div>
      <button type="button" onClick={() => void saveKit()} className="w-full rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-white hover:brightness-110">{saved ? 'Kit guardado' : 'Guardar kit de marca'}</button>
    </div>
  )
}

function MockupOptions({ engineRef }: { engineRef: RefObject<CanvasEngine | null> }) {
  const doc = useEditorStore((state) => state.doc)

  function addMockup(kind: 'phone' | 'shirt' | 'mug') {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return

    let designPreview = TRANSPARENT_PNG
    try {
      designPreview = engineRef.current?.exportDataUrl('png', 0.5) ?? TRANSPARENT_PNG
      if (designPreview.length > 7_800_000) designPreview = engineRef.current?.exportDataUrl('jpeg', 0.35, 0.78) ?? TRANSPARENT_PNG
    } catch {
      designPreview = TRANSPARENT_PNG
    }

    const specs = {
      phone: {
        width: 600, height: 1000, area: [165, 105, 270, 760] as const,
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1000" viewBox="0 0 600 1000"><defs><linearGradient id="body" x2="1" y2="1"><stop stop-color="#64748b"/><stop offset=".35" stop-color="#111827"/><stop offset="1" stop-color="#020617"/></linearGradient></defs><rect x="88" y="18" width="424" height="964" rx="76" fill="url(#body)" stroke="#94a3b8" stroke-width="8"/><rect x="112" y="42" width="376" height="916" rx="58" fill="#f8fafc"/><rect x="230" y="50" width="140" height="18" rx="9" fill="#0f172a"/><circle cx="300" cy="932" r="9" fill="#94a3b8"/></svg>',
      },
      shirt: {
        width: 900, height: 800, area: [320, 285, 260, 300] as const,
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="800" viewBox="0 0 900 800"><defs><linearGradient id="fabric" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="#e2e8f0"/><stop offset="1" stop-color="#94a3b8"/></linearGradient></defs><path d="M300 92 L420 130 Q450 190 480 130 L600 92 L770 240 L670 390 L590 335 L590 760 L310 760 L310 335 L230 390 L130 240 Z" fill="url(#fabric)" stroke="#64748b" stroke-width="8" stroke-linejoin="round"/><path d="M420 130 Q450 230 480 130" fill="none" stroke="#94a3b8" stroke-width="8"/><path d="M310 335 L310 760 M590 335 L590 760" stroke="#cbd5e1" stroke-width="4" opacity=".8"/></svg>',
      },
      mug: {
        width: 1000, height: 700, area: [330, 245, 340, 270] as const,
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700"><defs><linearGradient id="ceramic" x2="1" y2="0"><stop stop-color="#94a3b8"/><stop offset=".18" stop-color="#fff"/><stop offset=".72" stop-color="#e2e8f0"/><stop offset="1" stop-color="#64748b"/></linearGradient></defs><path d="M720 190 C920 150 930 520 720 500" fill="none" stroke="#94a3b8" stroke-width="72"/><path d="M720 190 C880 180 890 470 720 500" fill="none" stroke="#e2e8f0" stroke-width="42"/><rect x="190" y="120" width="560" height="500" rx="54" fill="url(#ceramic)" stroke="#64748b" stroke-width="8"/><ellipse cx="470" cy="125" rx="280" ry="34" fill="#f8fafc" stroke="#64748b" stroke-width="7"/><ellipse cx="470" cy="620" rx="280" ry="24" fill="#64748b" opacity=".28"/></svg>',
      },
    }[kind]

    const scale = Math.min((page.width * 0.58) / specs.width, (page.height * 0.72) / specs.height, 1)
    const width = Math.round(specs.width * scale)
    const height = Math.round(specs.height * scale)
    const x = Math.round((page.width - width) / 2)
    const y = Math.round((page.height - height) / 2)
    const base = createSvgNode(page, specs.svg, specs.width, specs.height)
    base.x = x
    base.y = y
    base.width = width
    base.height = height
    const [areaX, areaY, areaW, areaH] = specs.area
    const frame = createRectNode(page)
    frame.x = Math.round(x + areaX * scale)
    frame.y = Math.round(y + areaY * scale)
    frame.width = Math.round(areaW * scale)
    frame.height = Math.round(areaH * scale)
    frame.fill = kind === 'phone' ? '#f8fafc' : '#ffffff'
    frame.opacity = kind === 'shirt' ? 0.72 : 0.9
    frame.stroke = '#cbd5e1'
    frame.strokeWidth = 1
    frame.radius = 8
    const hasDesign = designPreview !== TRANSPARENT_PNG
    const slot = createImageNode(
      page,
      designPreview,
      hasDesign ? Math.max(1, Math.round(page.width * 0.5)) : 1,
      hasDesign ? Math.max(1, Math.round(page.height * 0.5)) : 1,
    )
    slot.x = frame.x
    slot.y = frame.y
    slot.width = frame.width
    slot.height = frame.height
    slot.radius = 8
    if (hasDesign) slot.crop = coverCropFor(frame.width, frame.height, slot.naturalWidth, slot.naturalHeight)
    useEditorStore.getState().addNodes([base, frame, slot])
  }

  return (
    <div className="mb-4 rounded-xl border border-line bg-surface-2/70 p-3">
      <SectionTitle>Mockups</SectionTitle>
      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" onClick={() => addMockup('phone')} className="rounded-lg border border-line px-1 py-2 text-[11px] text-slate-200 hover:border-accent">Celular</button>
        <button type="button" onClick={() => addMockup('shirt')} className="rounded-lg border border-line px-1 py-2 text-[11px] text-slate-200 hover:border-accent">Remera</button>
        <button type="button" onClick={() => addMockup('mug')} className="rounded-lg border border-line px-1 py-2 text-[11px] text-slate-200 hover:border-accent">Taza</button>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-400">Tu diseño actual aparece en el producto. También podés arrastrar otra imagen para reemplazarlo.</p>
    </div>
  )
}

function ShapeOptions({ engineRef }: { engineRef: RefObject<CanvasEngine | null> }) {
  const doc = useEditorStore((state) => state.doc)
  const addNode = useEditorStore((state) => state.addNode)
  const [assetQuery, setAssetQuery] = useState('')
  const packItems = usePackItems()
  const drawMode = useEditorStore((state) => state.drawMode)
  const setDrawMode = useEditorStore((state) => state.setDrawMode)
  const [drawColor, setDrawColor] = useState('#111827')
  const [drawWidth, setDrawWidth] = useState(8)
  const elementResultsRef = useRef<HTMLDivElement>(null)
  const scrollToResultsOnQuery = useRef(false)

  // Palabra rápida tocada: cuando aparecen los resultados, el panel
  // desliza hasta dejar la primera fila visible arriba. Escribir a mano
  // no dispara este scroll (no interrumpe la escritura).
  useEffect(() => {
    if (!scrollToResultsOnQuery.current) return
    scrollToResultsOnQuery.current = false
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => scrollPanelElementIntoView(elementResultsRef.current)),
    )
    return () => cancelAnimationFrame(id)
  }, [assetQuery])

  function add(kind: 'rect' | 'ellipse' | 'star' | 'triangle' | 'heart' | 'diamond' | 'line' | 'frame' | 'pill') {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return

    if (kind === 'rect' || kind === 'ellipse' || kind === 'star' || kind === 'triangle' || kind === 'heart' || kind === 'diamond') {
      addNode(
        kind === 'rect'
          ? createRectNode(page)
          : kind === 'ellipse'
            ? createEllipseNode(page)
            : kind === 'star'
              ? createStarNode(page)
              : kind === 'triangle'
                ? createTriangleNode(page)
                : kind === 'heart'
                  ? createHeartNode(page)
                  : createDiamondNode(page),
      )
      return
    }

    const node = createRectNode(page)
    if (kind === 'line') {
      node.width = Math.round(page.width * 0.64)
      node.height = Math.max(2, Math.round(page.width * 0.008))
      node.radius = Math.round(node.height / 2)
      node.fill = '#111827'
      node.strokeWidth = 0
    } else if (kind === 'frame') {
      node.width = Math.round(page.width * 0.78)
      node.height = Math.round(page.height * 0.78)
      node.radius = Math.round(page.width * 0.02)
      node.fill = page.background
      node.stroke = '#7c5cff'
      node.strokeWidth = Math.max(2, Math.round(page.width * 0.006))
    } else {
      node.width = Math.round(page.width * 0.46)
      node.height = Math.round(page.height * 0.075)
      node.radius = Math.round(node.height / 2)
      node.fill = '#111827'
      node.strokeWidth = 0
    }
    node.x = Math.round((page.width - node.width) / 2)
    node.y = Math.round((page.height - node.height) / 2)
    addNode(node)

    if (kind === 'pill') {
      const label = createTextNode(page, 'Tu botón')
      label.width = Math.round(page.width * 0.46)
      label.height = Math.round(page.height * 0.075)
      label.fontSize = Math.round(page.height * 0.03)
      label.fill = '#ffffff'
      label.x = Math.round((page.width - label.width) / 2)
      label.y = Math.round((page.height - label.height) / 2)
      addNode(label)
    }
  }

  /** Marco con forma listo para recibir una foto: fondo de color bloqueado + imagen recortada. */
  function addPhotoFrame(shape: 'circle' | 'star' | 'heart' | 'triangle') {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    const size = Math.round(Math.min(page.width, page.height) * 0.35)
    const x = Math.round((page.width - size) / 2)
    const y = Math.round((page.height - size) / 2)

    const backing =
      shape === 'circle'
        ? createEllipseNode(page)
        : shape === 'star'
          ? createStarNode(page)
          : shape === 'heart'
            ? createHeartNode(page)
            : createTriangleNode(page)
    backing.x = x - 6
    backing.y = y - 6
    backing.width = size + 12
    backing.height = size + 12
    backing.fill = '#7c5cff'
    backing.stroke = '#7c5cff'
    backing.strokeWidth = 0
    backing.locked = true
    addNode(backing)

    const image = createImageNode(page, TRANSPARENT_PNG, 1, 1)
    image.x = x
    image.y = y
    image.width = size
    image.height = size
    image.radius = 0
    image.frameShape = shape
    addNode(image)
  }

  function addCollage(layout: '2' | '3' | '4' | '1+2') {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return

    const cells: Array<[number, number, number, number]> =
      layout === '2'
        ? [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]]
        : layout === '3'
          ? [[0, 0, 1, 1 / 3], [0, 1 / 3, 1, 1 / 3], [0, 2 / 3, 1, 1 / 3]]
          : layout === '4'
            ? [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]]
            : [[0, 0, 0.55, 1], [0.55, 0, 0.45, 0.5], [0.55, 0.5, 0.45, 0.5]]

    const margin = Math.round(page.width * 0.045)
    const gap = Math.round(page.width * 0.022)
    const areaW = page.width - margin * 2
    const areaH = Math.round(page.height * 0.62)
    const areaX = margin
    const areaY = Math.round((page.height - areaH) / 2)
    const radius = Math.round(page.width * 0.018)

    const children: SceneNode[] = []
    for (const [fx, fy, fw, fh] of cells) {
      const x = Math.round(areaX + fx * areaW + (fx > 0 ? gap / 2 : 0))
      const y = Math.round(areaY + fy * areaH + (fy > 0 ? gap / 2 : 0))
      const w = Math.round(fw * areaW - (fx > 0 ? gap / 2 : 0) - (fx + fw < 1 ? gap / 2 : 0))
      const h = Math.round(fh * areaH - (fy > 0 ? gap / 2 : 0) - (fy + fh < 1 ? gap / 2 : 0))
      const frame = createRectNode(page)
      frame.x = x
      frame.y = y
      frame.width = w
      frame.height = h
      frame.radius = radius
      frame.fill = '#272b38'
      frame.stroke = '#7c5cff'
      frame.strokeWidth = Math.max(2, Math.round(page.width * 0.004))
      frame.locked = true
      children.push(frame)

      const image = createImageNode(page, TRANSPARENT_PNG, 1, 1)
      image.x = x + 6
      image.y = y + 6
      image.width = Math.max(1, w - 12)
      image.height = Math.max(1, h - 12)
      image.radius = Math.max(0, radius - 4)
      children.push(image)
    }

    const group: GroupNode = {
      id: createId('g'),
      type: 'group',
      x: areaX,
      y: areaY,
      width: areaW,
      height: areaH,
      rotation: 0,
      opacity: 1,
      locked: false,
      visible: true,
      children,
    }
    addNode(group)
  }

  function addSticker(symbol: string) {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    const node = createTextNode(page, symbol)
    node.fontSize = Math.round(Math.min(page.width, page.height) * 0.2)
    node.width = Math.round(node.fontSize * 1.4)
    node.height = Math.round(node.fontSize * 1.4)
    node.x = Math.round((page.width - node.width) / 2)
    node.y = Math.round((page.height - node.height) / 2)
    node.textAlign = 'center'
    node.fill = '#111827'
    addNode(node)
  }

  function addQr() {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    const url = window.prompt(
      'Pegá el link del QR (menú, WhatsApp, tu web o un texto):',
      'https://',
    )
    if (!url || !url.trim() || url.trim() === 'https://') return
    const qr = makeQrImage(url.trim())
    if (!qr.src) return
    const node = createImageNode(page, qr.src, qr.width, qr.height)
    node.width = Math.round(page.width * 0.5)
    node.height = node.width
    node.x = Math.round((page.width - node.width) / 2)
    node.y = Math.round((page.height - node.height) / 2)
    addNode(node)
  }

  async function addAsset(item: PackItem) {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    if (item.url.endsWith('.svg')) {
      try {
        const text = await (await fetch(item.url)).text()
        const size = parseSvgSize(text)
        addNode(createSvgNode(page, text, size.width, size.height))
      } catch {
        // Si no se pudo leer, se saltea el adorno.
      }
      return
    }
    const medidas = await medidasDe(item)
    if (!medidas) return
    const natW = medidas.w
    const natH = medidas.h
    // Un fondo con un marco/casillero vacío seleccionado va adentro de ese
    // marco. Con una foto normal seleccionada, el fondo va atrás de todo
    // y la foto queda intacta.
    const state = useEditorStore.getState()
    const selected =
      state.selection.length === 1
        ? page.nodes.find((node) => node.id === state.selection[0])
        : undefined
    if (item.folder === 'Fondos' && esMarcoParaFoto(selected)) {
      const base = { src: item.url, naturalWidth: natW, naturalHeight: natH }
      if ((selected.frameShape && selected.frameShape !== 'rect') || (selected.radius ?? 0) > 0 || selected.clipPathData) {
        state.run({
          type: 'updateNode',
          pageId: page.id,
          nodeId: selected.id,
          patch: { ...base, crop: coverCropFor(selected.width, selected.height, natW, natH) },
        })
      } else {
        const fit = Math.min(selected.width / natW, selected.height / natH)
        const w = Math.max(1, Math.round(natW * fit))
        const h = Math.max(1, Math.round(natH * fit))
        state.run({
          type: 'updateNode',
          pageId: page.id,
          nodeId: selected.id,
          patch: {
            ...base,
            width: w,
            height: h,
            x: Math.round(selected.x + selected.width / 2 - w / 2),
            y: Math.round(selected.y + selected.height / 2 - h / 2),
            crop: { left: 0, top: 0, right: 0, bottom: 0 },
          },
        })
      }
      return
    }
    if (item.folder === 'Fondos') {
      agregarFondoPagina(page, item.url, natW, natH)
      return
    }
    const node = createImageNode(page, item.url, natW, natH)
    const scale = Math.min((page.width * 0.4) / node.width, (page.height * 0.4) / node.height, 1)
    node.width = Math.max(1, Math.round(node.width * scale))
    node.height = Math.max(1, Math.round(node.height * scale))
    node.x = Math.round((page.width - node.width) / 2)
    node.y = Math.round((page.height - node.height) / 2)
    addNode(node)
  }

  function addSvgElement(item: (typeof SVG_ELEMENTOS)[number]) {
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    addNode(createSvgNode(page, item.svg, 100, 100))
  }

  const allAssets: PackItem[] = [
    ...BIBLIOTECA_ITEMS.map((item) => ({ ...item, pack: 'Biblioteca' })),
    ...packItems,
  ]
  const elementTerms = searchTerms(assetQuery)
  const elementResults = assetQuery.trim()
    ? allAssets.filter((item) => matchesTerms(item.search, elementTerms))
    : []
  const visibleResults = elementResults.slice(0, 120)

  return (
    <section className="min-w-[200px]">
      <SectionTitle>Dibujo</SectionTitle>
      <div className="mb-2 flex flex-wrap gap-1.5">
        <ChipButton
          active={drawMode !== null && !drawMode.eraser}
          onClick={() =>
            setDrawMode(
              drawMode && !drawMode.eraser
                ? null
                : { color: drawColor, width: drawWidth, eraser: false },
            )
          }
        >
          <span className="flex items-center gap-1">
            <Brush size={13} /> Pincel
          </span>
        </ChipButton>
        <ChipButton
          active={drawMode?.eraser === true}
          onClick={() =>
            setDrawMode(
              drawMode?.eraser
                ? null
                : { color: drawColor, width: drawWidth, eraser: true },
            )
          }
        >
          <span className="flex items-center gap-1">
            <Eraser size={13} /> Borrador
          </span>
        </ChipButton>
      </div>
      {drawMode && (
        <div className="mb-2 space-y-2">
          <div className="flex items-center gap-2">
            {!drawMode.eraser && (
              <input
                type="color"
                aria-label="Color del pincel"
                value={drawColor}
                onChange={(event) => {
                  setDrawColor(event.target.value)
                  setDrawMode({ color: event.target.value, width: drawWidth, eraser: false })
                }}
                className="h-7 w-9 cursor-pointer rounded-md border border-line bg-surface-2 p-0.5"
              />
            )}
            <span className="text-xs text-slate-400">{drawMode.eraser ? "Tamaño del borrador" : "Grosor"} {drawWidth} px</span>
          </div>
          <input
            type="range"
            aria-label="Grosor del pincel"
            min={2}
            max={60}
            step={1}
            value={drawWidth}
            onChange={(event) => {
              const width = Number(event.target.value)
              setDrawWidth(width)
              setDrawMode({ color: drawColor, width, eraser: drawMode.eraser })
            }}
            className="w-full accent-[#a855f7]"
          />
        </div>
      )}
      <p className="mb-1 text-[11px] leading-relaxed text-[#7d6b91]">
        {drawMode?.eraser
          ? 'Seleccioná una imagen y pasá el borrador para quitar partes. Sin imagen seleccionada, borra trazos.'
          : drawMode
            ? 'Dibujá sobre el lienzo. Sale como un elemento que podés mover y recolorear.'
            : 'Dibujá libre sobre el lienzo o borrá trazos con el borrador.'}
      </p>

      <BrandKitOptions />
      <MockupOptions engineRef={engineRef} />

      <SectionTitle>Buscar en los packs</SectionTitle>
      <input
        value={assetQuery}
        onChange={(event) => setAssetQuery(event.target.value)}
        placeholder="Buscar corazón, flores, gamer…"
        aria-label="Buscar elementos en los packs"
        className="mb-2 w-full rounded-lg border border-line bg-surface-2 px-2 py-2 text-sm text-slate-100 focus:border-accent focus:outline-none"
      />
      <div className="mb-2 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 [&>button]:shrink-0">
        {[
          'corazones',
          'flores',
          'animales',
          'gamer',
          'estrellas',
          'hojas',
          'profesiones',
          'cumpleaños',
          'fondos',
          'marcos',
        ].map((word) => (
          <ChipButton
            key={word}
            active={assetQuery.trim().toLowerCase() === word}
            onClick={() => {
              scrollToResultsOnQuery.current = true
              setAssetQuery(word)
            }}
          >
            {word}
          </ChipButton>
        ))}
      </div>
      {assetQuery.trim() ? (
        elementResults.length === 0 ? (
          <p className="text-[11px] text-[#7d6b91]">
            Sin resultados para “{assetQuery.trim()}”. Probá con otra palabra.
          </p>
        ) : (
          <>
            <p className="mb-2 text-[11px] text-[#7d6b91]">
              {elementResults.length} resultados para “{assetQuery.trim()}”
              {elementResults.length > visibleResults.length &&
                ` (mostrando ${visibleResults.length})`}
            </p>
            <div ref={elementResultsRef} className="grid grid-cols-4 gap-1.5">
              {visibleResults.map((item) => (
                <button
                  key={item.url}
                  type="button"
                  title={item.name}
                  aria-label={`Agregar ${item.name}`}
                  onClick={() => void addAsset(item)}
                  className="overflow-hidden rounded-lg border border-line bg-surface-2/60 p-1 transition hover:border-accent/60"
                >
                  <img
                    src={item.url}
                    alt={item.name}
                    loading="lazy"
                    className="h-14 w-full object-contain"
                  />
                </button>
              ))}
            </div>
          </>
        )
      ) : (
        <p className="text-[11px] leading-relaxed text-[#7d6b91]">
          Escribí una palabra y aparecen <strong>todos</strong> los que coinciden,
          de todos los packs juntos. No hace falta saber en cuál pack está.
        </p>
      )}

      <SectionTitle>Formas</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <ShapeButton label="Rectángulo" icon={Square} onClick={() => add('rect')} />
        <ShapeButton label="Elipse" icon={Circle} onClick={() => add('ellipse')} />
        <ShapeButton label="Estrella" icon={Star} onClick={() => add('star')} />
        <ShapeButton label="Triángulo" icon={Triangle} onClick={() => add('triangle')} />
        <ShapeButton label="Corazón" icon={Heart} onClick={() => add('heart')} />
        <ShapeButton label="Rombo" icon={Diamond} onClick={() => add('diamond')} />
        <ShapeButton label="Línea" icon={Minus} onClick={() => add('line')} />
        <ShapeButton label="Marco" icon={Frame} onClick={() => add('frame')} />
        <ShapeButton label="Botón" icon={RectangleHorizontal} onClick={() => add('pill')} />
        <ShapeButton
          label="Gráfico"
          icon={TrendingUp}
          onClick={() => {
            const chartPage = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
            if (chartPage) addNode(createChartNode(chartPage))
          }}
        />
        <ShapeButton
          label="Tabla"
          icon={Table}
          onClick={() => {
            const tablePage = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
            if (tablePage) addNode(createTableNode(tablePage))
          }}
        />
      </div>

      <SectionTitle>Marcos para fotos</SectionTitle>
      <div className="grid grid-cols-4 gap-2">
        <ShapeButton label="Círculo" icon={Circle} onClick={() => addPhotoFrame('circle')} />
        <ShapeButton label="Estrella" icon={Star} onClick={() => addPhotoFrame('star')} />
        <ShapeButton label="Corazón" icon={Heart} onClick={() => addPhotoFrame('heart')} />
        <ShapeButton label="Triángulo" icon={Triangle} onClick={() => addPhotoFrame('triangle')} />
      </div>
      <p className="text-[11px] leading-relaxed text-[#7d6b91]">
        Tocá la forma y después cambiá la imagen o soltá una foto encima.
      </p>

      <SectionTitle>Collage</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['2', '2 fotos'],
            ['3', '3 fotos'],
            ['4', '4 fotos'],
            ['1+2', '1 grande + 2'],
          ] as const
        ).map(([layout, label]) => (
          <button
            key={layout}
            type="button"
            onClick={() => addCollage(layout)}
            className="h-9 rounded-lg border border-line bg-surface-2/60 px-2 text-xs text-slate-300 transition hover:border-accent/60 hover:text-slate-100"
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-[11px] leading-relaxed text-[#7d6b91]">
        Cada casillero es una foto independiente: tocá la imagen y cambiala, o
        soltá una foto nueva encima.
      </p>

      <SectionTitle>Stickers</SectionTitle>
      <div className="grid grid-cols-5 gap-1.5">
        {STICKERS.map((symbol) => (
          <button
            key={symbol}
            type="button"
            title={`Agregar ${symbol}`}
            aria-label={`Agregar ${symbol}`}
            onClick={() => addSticker(symbol)}
            className="flex h-9 items-center justify-center rounded-lg border border-line bg-surface-2/60 text-lg transition hover:border-accent/60 hover:bg-surface-2"
          >
            {symbol}
          </button>
        ))}
      </div>

      <SectionTitle>Extras</SectionTitle>
      <button
        type="button"
        onClick={addQr}
        className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-left text-slate-300 transition hover:border-accent/60 hover:text-slate-100"
      >
        <QrCode size={20} />
        <span className="text-[11px] leading-tight">
          Código QR
          <span className="block text-[#7d6b91]">Para menú, WhatsApp o tu web</span>
        </span>
      </button>

      <SectionTitle>Genag SVG</SectionTitle>
      <div className="grid grid-cols-4 gap-1.5">
        {SVG_ELEMENTOS.map((item) => (
          <button
            key={item.name}
            type="button"
            title={item.name}
            aria-label={`Agregar ${item.name}`}
            onClick={() => addSvgElement(item)}
            className="overflow-hidden rounded-lg border border-line bg-surface-2/60 p-1 transition hover:border-accent/60"
          >
            <img src={item.url} alt={item.name} className="h-14 w-full object-contain" />
          </button>
        ))}
      </div>
      <p className="text-[11px] leading-relaxed text-[#7d6b91]">
        Adornos vectoriales: se insertan editables y se recolorean desde Propiedades.
      </p>

      <p className="mt-3 text-[11px] leading-relaxed text-[#7d6b91]">
        Después de insertar, cambiá color y tamaño en el panel de propiedades.
      </p>
    </section>
  )
}

function ShapeButton({
  label,
  icon: Icon,
  onClick,
}: {
  label: string
  icon: typeof Square
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface-2/60 py-3 text-slate-300 transition hover:border-accent/60 hover:text-slate-100"
    >
      <Icon size={22} />
      <span className="text-[11px]">{label}</span>
    </button>
  )
}

type WebImage = { url: string; thumb: string; title: string; license: string }

function UploadOptions() {
  const doc = useEditorStore((state) => state.doc)
  const addNode = useEditorStore((state) => state.addNode)
  const inputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [library, setLibrary] = useState<StoredAsset[]>([])
  const [webQuery, setWebQuery] = useState('')
  const [webBusy, setWebBusy] = useState(false)
  const [webSearched, setWebSearched] = useState(false)
  const [webResults, setWebResults] = useState<WebImage[]>([])

  useEffect(() => {
    let alive = true
    listAssets()
      .then((assets) => {
        if (alive) setLibrary(assets)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  /** Pone una imagen ya preparada: adentro de un marco vacío o como capa nueva encima. */
  function addPreparedImage(image: { src: string; width: number; height: number }, page: Page) {
    const state = useEditorStore.getState()
    const selected =
      state.selection.length === 1
        ? page.nodes.find((node) => node.id === state.selection[0])
        : undefined
    if (esMarcoParaFoto(selected)) {
      const base = { src: image.src, naturalWidth: image.width, naturalHeight: image.height }
      if ((selected.frameShape && selected.frameShape !== 'rect') || (selected.radius ?? 0) > 0 || selected.clipPathData) {
        state.run({
          type: 'updateNode',
          pageId: page.id,
          nodeId: selected.id,
          patch: { ...base, crop: coverCropFor(selected.width, selected.height, image.width, image.height) },
        })
      } else {
        const fit = Math.min(selected.width / image.width, selected.height / image.height)
        const w = Math.max(1, Math.round(image.width * fit))
        const h = Math.max(1, Math.round(image.height * fit))
        state.run({
          type: 'updateNode',
          pageId: page.id,
          nodeId: selected.id,
          patch: {
            ...base,
            width: w,
            height: h,
            x: Math.round(selected.x + selected.width / 2 - w / 2),
            y: Math.round(selected.y + selected.height / 2 - h / 2),
            crop: { left: 0, top: 0, right: 0, bottom: 0 },
          },
        })
      }
    } else {
      addNode(createImageNode(page, image.src, image.width, image.height))
    }
  }

  async function handleVideoFile(file: File | undefined) {
    if (!file) return
    const page = useEditorStore.getState().doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    if (!file.type.startsWith('video/')) {
      setError('Elegí un archivo de video válido.')
      return
    }
    if (file.size > 150 * 1024 * 1024) {
      setError('El video supera el límite de 150 MB.')
      return
    }
    setBusy(true)
    setError(null)
    const url = URL.createObjectURL(file)
    try {
      const metadata = await new Promise<{ width: number; height: number; duration: number; poster: string }>((resolve, reject) => {
        const video = document.createElement('video')
        video.preload = 'metadata'
        video.muted = true
        video.playsInline = true
        video.onloadedmetadata = () => {
          if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 3600) {
            reject(new Error('El video debe durar menos de 60 minutos.'))
            return
          }
          video.currentTime = Math.min(0.1, video.duration / 10)
        }
        video.onseeked = () => {
          const canvas = document.createElement('canvas')
          const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight))
          canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
          canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
          const context = canvas.getContext('2d')
          if (!context) { reject(new Error('No se pudo crear la vista previa.')); return }
          context.drawImage(video, 0, 0, canvas.width, canvas.height)
          resolve({ width: video.videoWidth, height: video.videoHeight, duration: video.duration, poster: canvas.toDataURL('image/jpeg', 0.82) })
        }
        video.onerror = () => reject(new Error('No se pudo leer el video. Probá con MP4 o WebM.'))
        video.src = url
      })
      const id = createId('vid')
      await saveVideoAsset({ id, name: file.name, blob: file, mimeType: file.type, duration: metadata.duration, width: metadata.width, height: metadata.height })
      const node = createImageNode(page, metadata.poster, metadata.width, metadata.height)
      Object.assign(node, {
        mediaType: 'video' as const,
        videoAssetId: id,
        videoDuration: metadata.duration,
        videoTrimStart: 0,
        videoTrimEnd: metadata.duration,
        videoPlaybackRate: 1,
        videoReverse: false,
        videoMuted: false,
        videoVolume: 1,
      })
      useEditorStore.getState().addNode(node)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo importar el video.')
    } finally {
      URL.revokeObjectURL(url)
      setBusy(false)
      if (videoInputRef.current) videoInputRef.current.value = ''
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return
    const page = doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return

    setBusy(true)
    setError(null)
    try {
      const image = await prepareImage(file)
      if (file.type.includes('svg')) {
        const text = await file.text()
        const size = parseSvgSize(text)
        addNode(createSvgNode(page, text, size.width, size.height))
      } else {
        addPreparedImage(image, page)
      }
      // Queda guardada en la librería para reutilizarla en otros diseños. Si
      // no hay espacio, el diseño igual ya tiene la imagen puesta.
      try {
        const asset: StoredAsset = {
          id: createId('a'),
          name: file.name,
          src: image.src,
          width: image.width,
          height: image.height,
          updatedAt: Date.now(),
        }
        await saveAsset(asset)
        setLibrary((current) => [asset, ...current])
      } catch {
        // Sin librería esta vez; el diseño no se afecta.
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo subir la imagen')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  function addFromLibrary(asset: StoredAsset) {
    const page = useEditorStore.getState().doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page) return
    addNode(createImageNode(page, asset.src, asset.width, asset.height))
  }

  /** Fotos gratis de internet (Wikimedia Commons, sin clave). Necesita conexión. */
  async function searchWeb() {
    const q = webQuery.trim()
    if (!q || webBusy) return
    setWebBusy(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrnamespace: '6',
        gsrsearch: `${q} filetype:bitmap`,
        gsrlimit: '24',
        prop: 'imageinfo',
        iiprop: 'url|size|mime|extmetadata',
        iiurlwidth: '480',
        format: 'json',
        origin: '*',
      })
      const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = (await response.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              title?: string
              index?: number
              imageinfo?: Array<{
                url?: string
                thumburl?: string
                mime?: string
                extmetadata?: { LicenseShortName?: { value?: string } }
              }>
            }
          >
        }
      }
      const results: WebImage[] = Object.values(data.query?.pages ?? {})
        .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
        .flatMap((page) => {
          const info = page.imageinfo?.[0]
          if (!info?.url) return []
          return [
            {
              url: info.url,
              thumb: info.thumburl || info.url,
              title: (page.title ?? 'Imagen de internet')
                .replace(/^File:/i, '')
                .replace(/\.[a-z0-9]+$/i, '')
                .replace(/_/g, ' '),
              license: info.extmetadata?.LicenseShortName?.value ?? '',
            },
          ]
        })
      setWebResults(results)
    } catch {
      setWebResults([])
      setError('No se pudo buscar en internet. Revisá tu conexión y probá de nuevo.')
    } finally {
      setWebBusy(false)
      setWebSearched(true)
    }
  }

  async function addWebImage(result: WebImage) {
    const page = useEditorStore.getState().doc.pages[useEditorStore.getState().activePageIndex] ?? doc.pages[0]
    if (!page || busy) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(result.url)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      let blob = await response.blob()
      // Los GIF/archivos gigantes se traen en su versión miniatura de Wikimedia.
      if (blob.size > 20 * 1024 * 1024 && result.thumb !== result.url) {
        const thumbResponse = await fetch(result.thumb)
        if (thumbResponse.ok) blob = await thumbResponse.blob()
      }
      if (blob.size > 20 * 1024 * 1024) throw new Error('La imagen es demasiado pesada')
      const ext =
        (result.url.split('?')[0]?.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') ||
        'jpg'
      const type = blob.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`
      const file = new File([blob], `web-${Date.now()}.${ext}`, { type })
      const image = await prepareImage(file)
      addPreparedImage(image, page)
      try {
        const asset: StoredAsset = {
          id: createId('a'),
          name: result.title.slice(0, 80),
          src: image.src,
          width: image.width,
          height: image.height,
          updatedAt: Date.now(),
        }
        await saveAsset(asset)
        setLibrary((current) => [asset, ...current])
      } catch {
        // Sin librería esta vez; el diseño igual ya tiene la imagen puesta.
      }
    } catch {
      setError('No se pudo traer esa imagen (el sitio no lo permite). Probá con otra.')
    } finally {
      setBusy(false)
    }
  }

  function removeFromLibrary(asset: StoredAsset) {
    setLibrary((current) => current.filter((item) => item.id !== asset.id))
    void deleteAsset(asset.id).catch(() => {
      void listAssets().then(setLibrary).catch(() => {})
    })
  }

  return (
    <section className="min-w-[220px]">
      <SectionTitle>Subir imagen</SectionTitle>
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-surface-2/40 px-4 py-8 text-slate-400 transition hover:border-accent/60 hover:text-slate-100 disabled:opacity-50"
      >
        <ImagePlus size={26} />
        <span className="text-xs">{busy ? 'Procesando…' : 'Elegir imagen'}</span>
        <span className="text-[10px] text-[#9b8ab0]">JPG, PNG, WebP o SVG · hasta 20 MB</span>
      </button>
      <div className="mt-2">
        <button type="button" disabled={busy} onClick={() => videoInputRef.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-3 py-3 text-xs font-medium text-slate-100 transition hover:bg-accent/20 disabled:opacity-50">
          <span>＋</span> {busy ? 'Procesando…' : 'Importar clip de video'}
        </button>
        <input ref={videoInputRef} type="file" accept="video/mp4,video/webm,video/quicktime,video/*" aria-label="Elegir video" className="sr-only" onChange={(event) => void handleVideoFile(event.target.files?.[0])} />
        <p className="mt-1 text-[10px] text-[#7d6b91]">MP4, WebM o MOV · hasta 150 MB. El original queda guardado en este dispositivo.</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="Elegir archivo de imagen"
        className="sr-only"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      {error && <p className="mt-2 text-[11px] text-rose-400">{error}</p>}
      <p className="mt-3 text-[11px] leading-relaxed text-[#7d6b91]">
        Las imágenes se achican al importarlas para que el celular no se quede sin memoria.
        También quedan guardadas abajo, en tu librería.
      </p>

      <div className="mt-5 border-t border-line pt-4">
        <SectionTitle>Buscar en internet</SectionTitle>
        <div className="flex gap-1.5">
          <input
            value={webQuery}
            onChange={(event) => setWebQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void searchWeb()
            }}
            placeholder="Ej.: atardecer, gato, fútbol…"
            aria-label="Buscar imágenes en internet"
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-slate-100 placeholder:text-[#9b8ab0] focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            disabled={webBusy || !webQuery.trim()}
            onClick={() => void searchWeb()}
            className="shrink-0 rounded-lg bg-gradient-to-r from-accent to-accent-2 px-3 py-1.5 text-xs font-medium text-white shadow-lg shadow-accent/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {webBusy ? 'Buscando…' : 'Buscar'}
          </button>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[#7d6b91]">
          Fotos gratis con licencia libre (Wikimedia Commons). Tocá una para ponerla en el diseño. Necesita internet.
        </p>
        {webSearched && !webBusy && webResults.length === 0 && (
          <p className="mt-2 text-[11px] text-[#7d6b91]">
            No encontré imágenes para eso. Probá con otra palabra.
          </p>
        )}
        {webResults.length > 0 && (
          <div className="mt-2 grid grid-cols-3 gap-2">
            {webResults.map((result) => (
              <button
                key={result.url}
                type="button"
                disabled={busy}
                onClick={() => void addWebImage(result)}
                title={`${result.title}${result.license ? ` · Licencia ${result.license}` : ''}`}
                aria-label={`Poner en el diseño: ${result.title}`}
                className="overflow-hidden rounded-lg border border-line bg-surface-2/60 p-1 text-left transition hover:border-accent/60 disabled:opacity-50"
              >
                <img src={result.thumb} alt={result.title} loading="lazy" className="h-16 w-full rounded object-cover" />
                <span className="mt-1 block truncate text-[9px] text-slate-300">{result.title}</span>
                {result.license && (
                  <span className="block text-[8px] uppercase text-[#9b8ab0]">{result.license}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <SectionTitle>Mis imágenes</SectionTitle>
        {library.length === 0 ? (
          <p className="text-[11px] leading-relaxed text-[#7d6b91]">
            Todavía no guardaste ninguna. Las fotos que subas aparecen acá para usarlas
            en cualquier diseño.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {library.map((asset) => (
                <div key={asset.id} className="group relative min-w-0">
                  <button
                    type="button"
                    title={`Agregar ${asset.name}`}
                    aria-label={`Agregar ${asset.name} al diseño`}
                    onClick={() => addFromLibrary(asset)}
                    className="block w-full overflow-hidden rounded-lg border border-line bg-surface-2 transition hover:border-accent/60"
                  >
                    <img
                      src={asset.src}
                      alt={asset.name}
                      className="h-20 w-full object-cover"
                      loading="lazy"
                    />
                  </button>
                  <button
                    type="button"
                    title="Borrar de la librería"
                    aria-label={`Borrar ${asset.name} de la librería`}
                    onClick={() => removeFromLibrary(asset)}
                    className="absolute right-1 top-1 rounded-md bg-black/60 p-1 text-slate-300 opacity-0 backdrop-blur transition hover:text-rose-400 focus:opacity-100 group-hover:opacity-100"
                  >
                    <Trash2 size={12} />
                  </button>
                  <div className="truncate px-0.5 pt-1 text-[10px] text-[#7d6b91]" title={asset.name}>
                    {asset.name}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[#7d6b91]">
              Tocá una imagen para agregarla al diseño. Borrarla de acá no toca los
              diseños que ya la usan.
            </p>
          </>
        )}
      </div>
    </section>
  )
}

function LayersOptions() {
  const page = useEditorStore((state) => state.doc.pages[state.activePageIndex] ?? state.doc.pages[0])
  const selection = useEditorStore((state) => state.selection)
  const select = useEditorStore((state) => state.select)
  const run = useEditorStore((state) => state.run)

  if (!page) return null
  const nodes = [...page.nodes].reverse()

  function toggleVisible(node: SceneNode) {
    if (!page) return
    run({
      type: 'updateNode',
      pageId: page.id,
      nodeId: node.id,
      patch: { visible: !node.visible },
    })
  }

  function move(nodeId: string, direction: 'forward' | 'backward') {
    if (!page) return
    const index = page.nodes.findIndex((node) => node.id === nodeId)
    if (index < 0) return
    const target = direction === 'forward' ? Math.min(index + 1, page.nodes.length - 1) : Math.max(index - 1, 0)
    run({ type: 'moveNode', pageId: page.id, nodeId, toIndex: target })
  }

  function moveTo(nodeId: string, where: 'front' | 'back') {
    if (!page) return
    run({
      type: 'moveNode',
      pageId: page.id,
      nodeId,
      toIndex: where === 'front' ? page.nodes.length - 1 : 0,
    })
  }

  function remove(nodeId: string) {
    if (!page) return
    run({ type: 'removeNode', pageId: page.id, nodeId })
    if (selection.includes(nodeId)) select(selection.filter((id) => id !== nodeId))
  }

  return (
    <section className="min-w-[220px]">
      <SectionTitle>Capas</SectionTitle>
      {nodes.length === 0 && (
        <p className="text-xs text-[#7d6b91]">Todavía no hay nada en el lienzo.</p>
      )}
      <ul className="flex flex-col gap-1">
        {nodes.map((node) => {
          const selected = selection.includes(node.id)
          return (
            <li
              key={node.id}
              className={`rounded-xl border px-2.5 py-2.5 ${
                selected ? 'border-accent/60 bg-accent/10' : 'border-line bg-surface-2/40'
              }`}
            >
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => select([node.id])}
                  className="min-w-0 flex-1 truncate text-left text-xs text-slate-300"
                >
                  {nodeLabel(node)}
                </button>
                <button
                  type="button"
                  title={node.visible ? 'Ocultar' : 'Mostrar'}
                  onClick={() => toggleVisible(node)}
                  className="rounded-lg p-2 text-[#7d6b91] transition hover:bg-surface-2 hover:text-slate-100"
                >
                  {node.visible ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
                <button
                  type="button"
                  title="Eliminar"
                  onClick={() => remove(node.id)}
                  className="rounded-lg bg-rose-100 p-2 text-rose-600 transition hover:bg-rose-200"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              {selected && (
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveTo(node.id, 'front')}
                    className="flex h-9 items-center justify-center gap-1 rounded-lg border border-white/[0.10] bg-[#21182b] text-[11px] font-medium text-slate-200 transition hover:border-accent/60"
                  >
                    <ArrowUpToLine size={13} /> Al frente
                  </button>
                  <button
                    type="button"
                    onClick={() => move(node.id, 'forward')}
                    className="flex h-9 items-center justify-center gap-1 rounded-lg border border-white/[0.10] bg-[#21182b] text-[11px] font-medium text-slate-200 transition hover:border-accent/60"
                  >
                    <ChevronUp size={13} /> Subir
                  </button>
                  <button
                    type="button"
                    onClick={() => move(node.id, 'backward')}
                    className="flex h-9 items-center justify-center gap-1 rounded-lg border border-white/[0.10] bg-[#21182b] text-[11px] font-medium text-slate-200 transition hover:border-accent/60"
                  >
                    <ChevronDown size={13} /> Bajar
                  </button>
                  <button
                    type="button"
                    onClick={() => moveTo(node.id, 'back')}
                    className="flex h-9 items-center justify-center gap-1 rounded-lg border border-white/[0.10] bg-[#21182b] text-[11px] font-medium text-slate-200 transition hover:border-accent/60"
                  >
                    <ArrowDownToLine size={13} /> Al fondo
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
