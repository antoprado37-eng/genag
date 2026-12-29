import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Aperture,
  ArrowRight,
  Camera,
  Copy,
  Download,
  FolderOpen,
  Heart,
  Home as HomeIcon,
  Image,
  LayoutTemplate,
  Loader2,
  MessageCircle,
  MonitorPlay,
  MoreHorizontal,
  Pencil,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react'
import { createId } from '../lib/document/factory'
import { parseTemplateZip } from '../lib/assets/templatesZip'
import { safeParseDocument, type DesignDocument } from '../lib/document/schema'
import { downloadJson } from '../lib/export/download'
import { DEFAULT_PRESET, PRESETS, fitInBox, type Preset } from '../lib/formats'
import { previewOf, type Preview } from '../lib/preview'
import { PreviewThumb } from './PreviewThumb'
import {
  deleteCustomTemplate,
  deleteProject,
  listCustomTemplates,
  listProjects,
  loadProject,
  saveCustomTemplate,
  saveProject,
  toggleProjectFavorite,
  type CustomTemplate,
  type ProjectSummary,
} from '../lib/storage/local'
import {
  TEMPLATES,
  TEMPLATE_CATEGORIES,
  templatesByCategory,
  type Template,
  type TemplateCategory,
} from '../lib/templates'

type Props = {
  onPick: (preset: Preset) => void
  onOpenProject: (doc: DesignDocument) => void
}

type View = 'inicio' | 'plantillas' | 'proyectos' | 'favoritos' | 'papelera' | 'biblioteca' | 'cuenta'
type RailId = View | 'ia'

const RAIL: Array<{ id: RailId; label: string; icon: typeof HomeIcon }> = [
  { id: 'inicio', label: 'Inicio', icon: HomeIcon },
  { id: 'plantillas', label: 'Plantillas', icon: LayoutTemplate },
  { id: 'proyectos', label: 'Proyectos', icon: FolderOpen },
  { id: 'favoritos', label: 'Favoritos', icon: Heart },
  { id: 'biblioteca', label: 'Biblioteca', icon: Image },
  { id: 'ia', label: 'GENAG IA', icon: Sparkles },
  { id: 'papelera', label: 'Papelera', icon: Trash2 },
  { id: 'cuenta', label: 'Cuenta', icon: User },
]

const GROUPS = ['Redes sociales', 'Impresión', 'Video'] as const

type SocialFormat = { id: string; label: string; detail: string; icon: typeof Camera }
const SOCIAL_FORMATS: SocialFormat[] = [
  { id: 'ig-post', label: 'Publicación', detail: 'Posteo · 1080×1080', icon: Camera },
  { id: 'ig-story', label: 'Historia', detail: 'Vertical · 1080×1920', icon: Aperture },
  { id: 'video-9-16', label: 'Video', detail: 'Vertical · 1080×1920', icon: Play },
  { id: 'yt-thumb', label: 'Miniatura', detail: 'YouTube · 1280×720', icon: MonitorPlay },
  { id: 'fb-post', label: 'Más formatos', detail: 'Facebook, TikTok, WhatsApp y Pinterest', icon: MoreHorizontal },
  { id: 'ig-post', label: 'Instagram', detail: 'Posteo · 1080×1080', icon: Camera },
  { id: 'fb-post', label: 'Facebook', detail: 'Posteo y portada · 1200×630', icon: MessageCircle },
  { id: 'ig-post', label: 'WhatsApp', detail: 'Estado e imagen · 1080×1080', icon: MessageCircle },
  { id: 'ig-story', label: 'Pinterest', detail: 'Pin vertical · 1080×1920', icon: Pin },
  { id: 'video-16-9', label: 'TikTok', detail: 'Video vertical · 1080×1920', icon: MonitorPlay },
]

type CategoryShortcut = {
  label: string
  hint: string
  icon: typeof Heart
  category?: TemplateCategory
  /** Imagen real del pack para la tarjeta oscura (cuando existe). */
  image?: string
  /** Imagen de portada del ZIP GENAG_Portada_Movil (exacta a la foto). */
  cover?: string
}
const CATEGORY_SHORTCUTS: CategoryShortcut[] = [
  {
    label: 'Redes sociales',
    hint: 'Historias, reels y posteos',
    icon: Heart,
    category: 'Historias',
    image: '/packs/elementos/coquette-trazos/corazones/053_clasico_relleno_liso.svg',
    cover: '/brand/portada/redes-sociales.png',
  },
  {
    label: 'Cumpleaños',
    hint: 'Invitaciones y festejos',
    icon: Sparkles,
    category: 'Invitaciones',
    image: '/packs/elementos/cumpleanos-delicados/01_globos/01_globo_clasico.svg',
    cover: '/brand/portada/cumpleanos.png',
  },
  {
    label: 'Gaming',
    hint: 'Torneo, clan y streameo',
    icon: MonitorPlay,
    category: 'Flyers',
    image: '/packs/elementos/gamer-elementos/01_mandos_y_joysticks/001_mando_dual.png',
  },
  {
    label: 'Halloween',
    hint: 'Terror y fiesta',
    icon: Sparkles,
    category: 'Eventos',
  },
  {
    label: 'Navidad',
    hint: 'Fiestas y tarjetas',
    icon: Heart,
    category: 'Eventos',
  },
  {
    label: 'Viajes',
    hint: 'Portadas y recuerdos',
    icon: Camera,
    category: 'Portadas',
  },
  {
    label: 'Negocios',
    hint: 'Promos y catálogos',
    icon: Aperture,
    category: 'Promos',
    cover: '/brand/portada/negocios.png',
  },
  {
    label: 'Publicidad',
    hint: 'Flyers que venden',
    icon: MonitorPlay,
    category: 'Flyers',
  },
  {
    label: 'Naturaleza',
    hint: 'Fondo y calma',
    icon: Image,
    category: 'Tarjetas',
  },
  {
    label: 'Moda',
    hint: 'Estampados y marcas',
    icon: Sparkles,
    category: 'Ropa y estampados',
  },
  {
    label: 'Belleza',
    hint: 'Salones y cuidado',
    icon: Heart,
    category: 'Listas de precios',
  },
  {
    label: 'Educación',
    hint: 'CV y certificados',
    icon: Pencil,
    category: 'Currículums',
  },
  {
    label: 'Eventos',
    hint: 'Fiestas y encuentros',
    icon: Sparkles,
    category: 'Eventos',
  },
  {
    label: 'Invitaciones',
    hint: 'Bodas y celebraciones',
    icon: Heart,
    category: 'Invitaciones',
  },
  {
    label: 'Deportes',
    hint: 'Torneos y clubes',
    icon: MonitorPlay,
    category: 'Flyers',
  },
  {
    label: 'Música',
    hint: 'Shows y artistas',
    icon: Play,
    category: 'Eventos',
  },
  {
    label: 'Restaurantes',
    hint: 'Menús y promos',
    icon: Image,
    category: 'Menús',
  },
  {
    label: 'Fotografía',
    hint: 'Collages y portadas',
    icon: Camera,
    category: 'Portadas',
  },
  {
    label: 'Diseño gráfico',
    hint: 'Flyers, logos y marcas',
    icon: Aperture,
    category: 'Flyers',
    image: '/packs/elementos/collage-elementos/pinceladas/e131.svg',
    cover: '/brand/portada/diseno-grafico.png',
  },
  {
    label: 'Profesional',
    hint: 'Diplomas y tarjetas',
    icon: Aperture,
    category: 'Diplomas',
  },
]

const TRASH_KEY = 'genag-papelera'
const FAVORITES_KEY = 'genag-favoritos'

/** Portadas destacadas con imagen real del ZIP (en orden de la foto). */
const FEATURED_COVERS = [
  { name: 'SUEÑA GRANDE', cover: '/brand/portada/plantilla-suena-grande.png' },
  { name: 'Vive Feliz', cover: '/brand/portada/plantilla-vive-feliz.png' },
  { name: 'GAME ON', cover: '/brand/portada/plantilla-game-on.png' },
]

function loadIds(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

function saveIds(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // Sin almacenamiento local: la lista vive solo en esta pantalla.
  }
}

const dateFormat = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short' })

/** Busca sin importar mayúsculas ni acentos ("menu" encuentra "Menú"). */
function matchesQuery(text: string, query: string): boolean {
  const normalize = (value: string) =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const needle = normalize(query.trim())
  return !needle || normalize(text).includes(needle)
}

export default function Home({ onPick, onOpenProject }: Props) {
  const [view, setView] = useState<View>('inicio')
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('Redes sociales')
  const [category, setCategory] = useState<TemplateCategory | 'Todas'>('Todas')
  const [trashedIds, setTrashedIds] = useState<string[]>(() => loadIds(TRASH_KEY))
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadIds(FAVORITES_KEY))
  const [profileName, setProfileName] = useState(() => {
    try {
      return localStorage.getItem('genag-perfil-nombre') ?? ''
    } catch {
      return ''
    }
  })
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [importing, setImporting] = useState(false)
  const [importingTemplate, setImportingTemplate] = useState(false)
  const [importingZip, setImportingZip] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const templateInputRef = useRef<HTMLInputElement | null>(null)
  const zipInputRef = useRef<HTMLInputElement | null>(null)

  // Las miniaturas se arman una sola vez por visita, sin cargar el editor.
  const templatePreviews = useMemo(() => {
    const result: Record<string, Preview> = {}
    for (const template of TEMPLATES) {
      // Las plantillas con miniatura lista o carga al abrir no se construyen acá.
      if (template.preview) continue
      const built = template.build()
      if (built instanceof Promise) continue
      result[template.id] = previewOf(built)
    }
    return result
  }, [])

  const visiblePresets = PRESETS.filter(
    (preset) =>
      (group === 'Redes sociales' && (preset.group === 'Redes' || preset.group === 'Otros')) ||
      preset.group === group,
  )
  const customList: Template[] = customTemplates.map((item) => ({
    id: item.id,
    name: item.name,
    description: 'Tu plantilla guardada',
    category: (TEMPLATE_CATEGORIES as readonly string[]).includes(item.category)
      ? (item.category as TemplateCategory)
      : 'Promos',
    presetId: '',
    swatches: [],
    build: () => structuredClone(item.doc),
  }))
  const visibleTemplates = [...templatesByCategory(category), ...customList].filter((template) =>
    matchesQuery(`${template.name} ${template.description} ${template.category}`, query),
  )
  const homeTemplates = [...TEMPLATES, ...customList].filter((template) =>
    matchesQuery(`${template.name} ${template.description} ${template.category}`, query),
  )
  const visibleProjects = projects.filter(
    (project) =>
      matchesQuery(project.name, query) &&
      !trashedIds.includes(project.id) &&
      (view !== 'favoritos' || favoriteIds.includes(project.id)),
  )
  const trashedProjects = projects.filter((project) => trashedIds.includes(project.id))
  const trashedCount = trashedProjects.length

  function refreshProjects() {
    listProjects()
      .then((list) => setProjects(list))
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  // La API integrada guarda favoritos en IndexedDB: al cargar proyectos,
  // se suman los que ya estaban marcados ahí.
  useEffect(() => {
    if (projects.length === 0) return
    const fromDb = projects.filter((project) => project.favorite).map((project) => project.id)
    setFavoriteIds((current) => [...new Set([...current, ...fromDb])])
  }, [projects])

  useEffect(() => {
    let alive = true
    listProjects()
      .then((list) => {
        if (alive) setProjects(list)
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false)
      })
    listCustomTemplates()
      .then((list) => {
        if (alive) setCustomTemplates(list)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  async function openProject(project: ProjectSummary) {
    setBusyId(project.id)
    try {
      const doc = await loadProject(project.id)
      if (doc) onOpenProject(doc)
    } catch {
      window.alert('No se pudo abrir el diseño. Probá de nuevo.')
    } finally {
      setBusyId(null)
    }
  }

  async function removeProject(project: ProjectSummary) {
    if (!window.confirm(`¿Mandar "${project.name}" a la papelera? Podés restaurarlo desde ahí.`)) return
    const next = [...new Set([...trashedIds, project.id])]
    setTrashedIds(next)
    saveIds(TRASH_KEY, next)
  }

  function restoreProject(project: ProjectSummary) {
    const next = trashedIds.filter((id) => id !== project.id)
    setTrashedIds(next)
    saveIds(TRASH_KEY, next)
  }

  async function deleteForever(project: ProjectSummary) {
    if (!window.confirm(`¿Borrar para siempre "${project.name}"? No se puede recuperar.`)) return
    restoreProject(project)
    setProjects((current) => current.filter((item) => item.id !== project.id))
    try {
      await deleteProject(project.id)
    } catch {
      refreshProjects()
    }
  }

  function toggleFavorite(id: string) {
    const favorite = !favoriteIds.includes(id)
    const next = favorite
      ? [...favoriteIds, id]
      : favoriteIds.filter((item) => item !== id)
    setFavoriteIds(next)
    saveIds(FAVORITES_KEY, next)
    void toggleProjectFavorite(id, favorite).catch(() => refreshProjects())
  }

  async function removeCustomTemplate(id: string) {
    setCustomTemplates((current) => current.filter((item) => item.id !== id))
    try {
      await deleteCustomTemplate(id)
    } catch {
      listCustomTemplates()
        .then(setCustomTemplates)
        .catch(() => {})
    }
  }

  async function exportProject(project: ProjectSummary) {
    try {
      const doc = await loadProject(project.id)
      if (!doc) throw new Error('missing')
      downloadJson(doc, doc.name)
    } catch {
      window.alert('No se pudo exportar el diseño. Probá de nuevo.')
    }
  }

  async function duplicateProject(project: ProjectSummary) {
    setBusyId(project.id)
    try {
      const doc = await loadProject(project.id)
      if (!doc) throw new Error('missing')
      await saveProject({ ...doc, id: createId('d'), name: `${doc.name} copia` })
      refreshProjects()
    } catch {
      window.alert('No se pudo duplicar el diseño. Probá de nuevo.')
    } finally {
      setBusyId(null)
    }
  }

  async function renameProject(project: ProjectSummary) {
    const name = window.prompt('Nuevo nombre para el diseño:', project.name)?.trim()
    if (!name || name === project.name) return
    setBusyId(project.id)
    try {
      const doc = await loadProject(project.id)
      if (!doc) throw new Error('missing')
      await saveProject({ ...doc, name: name.slice(0, 120) })
      refreshProjects()
    } catch {
      window.alert('No se pudo renombrar el diseño. Probá de nuevo.')
    } finally {
      setBusyId(null)
    }
  }

  async function importProjectFile(file: File) {
    setImporting(true)
    try {
      const parsed = safeParseDocument(JSON.parse(await file.text()))
      if (!parsed.ok) throw new Error(parsed.error)
      // Copia nueva: importar dos veces no pisa el diseño original.
      await saveProject({ ...parsed.document, id: createId('d') })
      refreshProjects()
      setView('proyectos')
    } catch {
      window.alert('Ese archivo no es un diseño válido de Estudio.')
    } finally {
      setImporting(false)
    }
  }

  async function importTemplateFile(file: File) {
    setImportingTemplate(true)
    try {
      const parsed = safeParseDocument(JSON.parse(await file.text()))
      if (!parsed.ok) throw new Error(parsed.error)
      const name =
        window.prompt('Nombre de la plantilla:', parsed.document.name)?.trim() ||
        parsed.document.name
      const categoryRaw = window
        .prompt(`Categoría (${TEMPLATE_CATEGORIES.join(', ')}):`, 'Promos')
        ?.trim()
      const category =
        TEMPLATE_CATEGORIES.find((item) => item.toLowerCase() === categoryRaw?.toLowerCase()) ??
        'Promos'
      await saveCustomTemplate({
        id: createId('ct'),
        name: name.slice(0, 120),
        category,
        doc: { ...parsed.document, id: createId('d') },
      })
      setCustomTemplates(await listCustomTemplates())
    } catch {
      window.alert('Ese archivo no es una plantilla válida de Estudio.')
    } finally {
      setImportingTemplate(false)
    }
  }

  async function importTemplateZip(file: File) {
    setImportingZip(true)
    try {
      const entries = await parseTemplateZip(file)
      if (entries.length === 0) throw new Error('empty')
      const categoryRaw = window
        .prompt(
          `Categoría para las ${entries.length} plantillas (${TEMPLATE_CATEGORIES.join(', ')}):`,
          'Promos',
        )
        ?.trim()
      const category =
        TEMPLATE_CATEGORIES.find((item) => item.toLowerCase() === categoryRaw?.toLowerCase()) ??
        'Promos'
      for (const entry of entries) {
        await saveCustomTemplate({
          id: createId('ct'),
          name: entry.doc.name,
          category,
          doc: { ...entry.doc, id: createId('d') },
        })
      }
      setCustomTemplates(await listCustomTemplates())
      window.alert(
        `Se importaron ${entries.length} ${entries.length === 1 ? 'plantilla' : 'plantillas'}.`,
      )
    } catch {
      window.alert('Ese ZIP no tiene plantillas válidas de Estudio.')
    } finally {
      setImportingZip(false)
    }
  }

  async function openTemplate(template: Template) {
    try {
      onOpenProject(await template.build())
    } catch {
      window.alert('No se pudo abrir la plantilla. Probá de nuevo.')
    }
  }

  const heading =
    view === 'plantillas'
      ? 'Empezá con una plantilla'
      : view === 'proyectos'
        ? 'Tus proyectos'
        : view === 'favoritos'
          ? 'Favoritos'
          : view === 'papelera'
            ? 'Papelera'
            : view === 'biblioteca'
              ? 'Biblioteca'
              : view === 'cuenta'
                ? 'Mi cuenta y configuración'
                : '¿Qué vas a crear hoy?'

  const subtitle =
    view === 'plantillas'
      ? 'Elegí un diseño, cambiale el texto y ya tenés tu pieza lista.'
      : view === 'proyectos'
        ? 'Todo se guarda en este dispositivo, sin cuentas ni nube.'
        : view === 'favoritos'
          ? 'Tus diseños marcados con corazón, a mano.'
          : view === 'papelera'
            ? 'Lo mandado acá no se borra hasta que lo confirmes vos.'
            : view === 'biblioteca'
              ? 'Fondos, elementos, marcos y plantillas listos para usar.'
              : view === 'cuenta'
                ? 'Tu perfil vive solo en este dispositivo. Sin contraseñas ni pagos.'
                : 'Imaginá. Creá. Inspirá.'

  return (
    <div className="flex h-full bg-[#efe9fa] text-violet-950">
      <aside className="hidden w-[210px] shrink-0 flex-col border-r border-line bg-white px-3 py-4 lg:flex">
        <div className="flex items-center gap-3 px-2">
          <img src="/brand/genag-logo.jpg" alt="GENAG STUDIO" className="h-11 w-11 shrink-0 rounded-2xl object-cover ring-1 ring-white/20" />
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold tracking-wide text-violet-950">
              GENAG <span className="text-fuchsia-400">STUDIO</span>
            </div>
            <div className="font-serif text-[11px] italic text-violet-200/70">Imaginá. Creá. Inspirá.</div>
          </div>
        </div>

        <nav aria-label="Principal" className="mt-8 space-y-1">
          {RAIL.map(({ id, label, icon: Icon }) => {
            const active = id === view
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id !== 'ia') setView(id)
                }}
                title={id === 'ia' ? 'Pedí un diseño a GENAG IA desde el editor' : label}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition ${
                  active
                    ? 'bg-gradient-to-r from-accent to-accent-2 font-medium text-violet-950 shadow-lg shadow-accent/25'
                    : 'text-violet-900/70 hover:bg-surface-2/60 hover:text-violet-950'
                }`}
              >
                <Icon size={18} strokeWidth={1.8} />
                {label}
                {id === 'papelera' && trashedCount > 0 && (
                  <span className="ml-auto rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] leading-none text-violet-950">
                    {trashedCount}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="mt-auto rounded-2xl border border-line bg-surface-2/60 p-3">
          <div className="flex items-center gap-2 text-sm font-medium text-violet-950">
            <Sparkles size={16} className="text-fuchsia-300" /> GENAG IA
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-violet-900/60">
            Pedí un diseño en el editor y te arma propuestas editables.
          </p>
          <button
            type="button"
            onClick={() => onPick(DEFAULT_PRESET)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-accent to-accent-2 px-3 py-2 text-xs font-medium text-violet-950 shadow-lg shadow-accent/25 transition hover:opacity-95"
          >
            <Plus size={14} /> Crear diseño
          </button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col pb-28 lg:pb-0">
        <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-line bg-white/90 px-3 py-2 backdrop-blur md:px-6 lg:hidden">
          <img src="/brand/genag-logo.jpg" alt="GENAG STUDIO" className="h-10 w-10 shrink-0 rounded-2xl object-cover ring-1 ring-violet-200" />
          <div className="min-w-0">
            <div className="truncate text-base font-extrabold tracking-wide text-violet-950">
              GENAG <span className="text-fuchsia-600">STUDIO</span>
            </div>
            <div className="truncate font-serif text-[11px] italic text-violet-900/55">
              Imaginá. Creá. Inspirá.
            </div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <label className="relative hidden min-w-0 flex-1 items-center sm:flex sm:w-56 lg:w-72">
              <Search size={15} className="pointer-events-none absolute left-3 text-[#7d6b91]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setQuery('')
                }}
                placeholder="Buscar plantillas, recursos, diseños…"
                aria-label="Buscar plantillas, recursos y diseños"
                className="w-full rounded-full border border-line bg-surface py-2 pl-9 pr-3 text-sm text-violet-950 placeholder:text-[#9b8ab0] focus:border-accent focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => setView('cuenta')}
              title="Mi cuenta"
              aria-label="Mi cuenta y configuración"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-violet-900/70 transition hover:text-violet-950"
            >
              <User size={18} />
            </button>
          </div>
        </header>

        <header className="hidden min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-line bg-white/90 px-3 py-2 backdrop-blur md:px-6 lg:flex">
          <img src="/brand/genag-logo.jpg" alt="GENAG STUDIO" className="h-8 w-8 shrink-0 rounded-lg object-cover lg:hidden" />
          <div className="min-w-0 lg:hidden">
            <div className="truncate text-sm font-extrabold tracking-wide text-violet-950">
              GENAG <span className="text-fuchsia-400">STUDIO</span>
            </div>
          </div>
          <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
            {([
              ['inicio', 'Inicio'],
              ['plantillas', 'Plantillas'],
              ['proyectos', 'Proyectos'],
              ['favoritos', 'Favoritos'],
              ['biblioteca', 'Biblioteca'],
              ['papelera', 'Papelera'],
              ['cuenta', 'Cuenta'],
            ] as Array<[View, string]>).map(([item, label]) => (
              <button
                key={item}
                type="button"
                onClick={() => setView(item)}
                className={`rounded-lg px-3 py-1.5 text-sm transition ${
                  view === item
                    ? 'bg-gradient-to-r from-accent to-accent-2 text-violet-950 shadow-lg shadow-accent/25'
                    : 'text-violet-900/60 hover:bg-surface-2/60 hover:text-violet-950'
                }`}
              >
                {label}
                {item === 'papelera' && trashedCount > 0 ? ` (${trashedCount})` : ''}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-none">
            <label className="hidden min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 sm:flex sm:w-64 lg:w-72">
              <Search size={15} className="shrink-0 text-[#7d6b91]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setQuery('')
                }}
                placeholder="Buscar diseños y plantillas…"
                aria-label="Buscar diseños y plantillas"
                className="min-w-0 w-full bg-transparent text-sm text-violet-950 placeholder:text-[#9b8ab0] focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => onPick(DEFAULT_PRESET)}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-accent to-accent-2 px-3 py-2 text-sm font-medium text-violet-950 shadow-lg shadow-accent/25 transition hover:opacity-95"
            >
              <Plus size={15} /> <span className="hidden sm:inline">Crear diseño</span>
            </button>
            <button
              type="button"
              onClick={() => setView('cuenta')}
              title="Mi cuenta"
              aria-label="Mi cuenta y configuración"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-violet-900/70 transition hover:text-violet-950"
            >
              <User size={17} />
            </button>
          </div>
        </header>

        <div className="scroll-thin flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl px-3 pb-36 pt-4 sm:px-4 md:px-6 md:py-6 lg:pb-10 lg:pt-8">
            {view !== 'inicio' && (
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="text-2xl font-serif font-semibold tracking-tight text-violet-950 md:text-3xl">
                    {heading}
                  </h1>
                  <p className="mt-1 text-sm text-violet-900/60">{subtitle}</p>
                </div>
              </div>
            )}

            {view === 'inicio' && (
              <label className="mt-4 flex w-full items-center gap-2 rounded-full border border-line bg-white px-4 py-3 shadow-sm transition focus-within:border-accent/60 sm:hidden">
                <Search size={18} className="shrink-0 text-[#7d6b91]" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setQuery('')
                  }}
                  placeholder="Buscar plantillas, recursos, diseños…"
                  aria-label="Buscar plantillas, recursos y diseños"
                  className="w-full min-w-0 bg-transparent text-base text-violet-950 placeholder:text-[#9b8ab0] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setQuery('')}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#7d6b91] transition hover:bg-surface-2 hover:text-violet-950"
                  >
                    <X size={14} />
                  </button>
                )}
              </label>
            )}

            {view === 'inicio' && (
              <>
                <section aria-label="Formatos para redes" className="mt-2">
                  <div className="genag-card relative overflow-hidden rounded-[1.35rem] shadow-xl shadow-fuchsia-600/20">
                    <img
                      src="/brand/portada/banner-con-texto.png"
                      alt="GENAG STUDIO — Imaginá. Creá. Inspirá."
                      className="block h-auto w-full object-cover"
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-5 gap-2">
                    {SOCIAL_FORMATS.slice(0, 5).map((format) => {
                      const preset = PRESETS.find((item) => item.id === format.id)
                      const Icon = format.icon
                      return (
                        <button
                          key={`${format.label}-${format.id}`}
                          type="button"
                          disabled={!preset}
                          onClick={() => preset && onPick(preset)}
                          title={`${format.label} · ${format.detail}`}
                          className="genag-card flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-violet-200 bg-gradient-to-br from-[#7c3aed] to-[#c026d3] px-1 py-3 text-white shadow-lg shadow-fuchsia-600/20 transition hover:-translate-y-0.5 disabled:opacity-50"
                        >
                          <Icon size={20} />
                          <span className="max-w-full truncate text-[10px] font-medium sm:text-[11px]">{format.label}</span>
                        </button>
                      )
                    })}
                  </div>
                  <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {SOCIAL_FORMATS.slice(5).map((format) => {
                      const preset = PRESETS.find((item) => item.id === format.id)
                      const Icon = format.icon
                      return (
                        <button
                          key={`${format.label}-${format.id}`}
                          type="button"
                          disabled={!preset}
                          onClick={() => preset && onPick(preset)}
                          title={`${format.label} · ${format.detail}`}
                          className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-xs font-medium text-violet-900 shadow-sm transition hover:border-accent/60"
                        >
                          <Icon size={15} className="text-fuchsia-600" />
                          {format.label}
                        </button>
                      )
                    })}
                  </div>
                </section>

                <section aria-label="Categorías populares" className="mt-10">
                  <div className="flex items-end justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="h-6 w-1.5 rounded-full bg-gradient-to-b from-accent to-accent-2" aria-hidden />
                      <div>
                        <h2 className="text-xl font-bold text-violet-950">Categorías populares</h2>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCategory('Todas')
                        setView('plantillas')
                      }}
                      className="flex shrink-0 items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-950"
                    >
                      Ver todas <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    {CATEGORY_SHORTCUTS.slice(0, 4).map((item) => {
                      const Icon = item.icon
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setCategory(item.category ?? 'Todas')
                            setView('plantillas')
                          }}
                          className="genag-card relative h-32 overflow-hidden rounded-2xl border border-violet-200 bg-gradient-to-br from-[#6d28d9] via-[#c026d3] to-[#7c3aed] p-3 text-left text-white shadow-lg shadow-fuchsia-600/25 transition hover:-translate-y-0.5"
                        >
                          {item.cover ? (
                            <img
                              src={item.cover}
                              alt=""
                              aria-hidden
                              loading="lazy"
                              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                            />
                          ) : item.image ? (
                            <img
                              src={item.image}
                              alt=""
                              aria-hidden
                              loading="lazy"
                              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                            />
                          ) : (
                            <span className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/20 blur-xl" aria-hidden />
                          )}
                          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-violet-950/45 via-transparent to-transparent" aria-hidden />
                          <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-sm">
                            <Icon size={26} />
                          </span>
                          <span className="relative mt-3 block truncate text-base font-semibold text-white drop-shadow">{item.label}</span>
                          <span className="relative mt-0.5 block text-[11px] text-white/80">{item.hint}</span>
                        </button>
                      )
                    })}
                  </div>
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {CATEGORY_SHORTCUTS.slice(4).map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setCategory(item.category ?? 'Todas')
                          setView('plantillas')
                        }}
                        className="shrink-0 rounded-full border border-line bg-surface px-3.5 py-2 text-sm text-violet-900 shadow-sm transition hover:border-accent/60"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </section>

                <div className="mt-8 flex flex-wrap gap-1.5">
                  {GROUPS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGroup(g)}
                      className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                        g === group
                          ? 'bg-gradient-to-r from-accent to-accent-2 text-violet-950 shadow-lg shadow-accent/25'
                          : 'bg-surface-2 text-violet-900 hover:bg-surface-2/70'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {visiblePresets.map((preset) => (
                    <PresetCard key={preset.id} preset={preset} onPick={onPick} />
                  ))}
                </div>

              </>
            )}

            {view === 'biblioteca' && (
              <section aria-label="Biblioteca de recursos" className="mt-8">
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { title: 'Fondos', detail: '400 fondos listos (cuadrados y verticales)', action: 'Ver fondos' },
                    { title: 'Elementos y marcos', detail: '2.481 recursos para sumar capas', action: 'Ver plantillas' },
                    { title: 'Sin internet', detail: 'Ya están en la app; no requieren cuenta', action: 'Crear diseño' },
                  ].map((item, index) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => {
                        if (index === 2) onPick(DEFAULT_PRESET)
                        else {
                          setCategory('Todas')
                          setView('plantillas')
                        }
                      }}
                      className="genag-card rounded-2xl border border-line bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:border-accent/60"
                    >
                      <span className="block text-sm font-medium text-violet-950">{item.title}</span>
                      <span className="mt-1 block text-[11px] leading-relaxed text-violet-900/50">{item.detail}</span>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-fuchsia-300">
                        {item.action} <ArrowRight size={13} />
                      </span>
                    </button>
                  ))}
                </div>
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-violet-900/55">
                  La biblioteca completa se abre dentro del editor: Fondos, Marcos, Elementos, Fotos y Stickers,
                  con búsqueda por tema y color. Los packs nuevos se suman sin borrar los actuales.
                </p>
              </section>
            )}

            {view === 'cuenta' && (
              <section aria-label="Mi cuenta y configuración" className="mt-8 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
                <div className="rounded-2xl border border-line bg-surface p-4">
                  <label className="block text-xs font-medium text-violet-900/70" htmlFor="genag-profile-name">
                    Nombre para mostrar
                  </label>
                  <input
                    id="genag-profile-name"
                    value={profileName}
                    onChange={(event) => {
                      setProfileName(event.target.value)
                      try {
                        localStorage.setItem('genag-perfil-nombre', event.target.value)
                      } catch {
                        // Solo vive en esta pantalla si no hay almacenamiento.
                      }
                    }}
                    placeholder="Tu nombre o tu marca"
                    className="mt-2 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-violet-950 placeholder:text-violet-100/35 focus:border-accent/60 focus:outline-none"
                  />
                  <p className="mt-2 text-[11px] leading-relaxed text-violet-900/45">
                    Cuenta local en este dispositivo. GENAG no pide contraseña ni cobra por usarla.
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-violet-950">
                    <Settings size={16} className="text-fuchsia-300" /> Configuración del editor
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-violet-900/50">
                    Herramientas, capas, efectos, animaciones y exportaciones siguen en el editor, sin cambios.
                  </p>
                  <button
                    type="button"
                    onClick={() => onPick(DEFAULT_PRESET)}
                    className="mt-4 flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-accent to-accent-2 px-3 py-2 text-sm font-medium text-violet-950 shadow-lg shadow-accent/25 transition hover:opacity-95"
                  >
                    <Plus size={15} /> Abrir editor
                  </button>
                </div>
              </section>
            )}

            {view === 'inicio' && (
              <>
                <section aria-label="Herramientas rápidas" className="mt-8">
                  <SectionHeading
                    title="Herramientas"
                    hint="Accesos reales al editor: capas, textos, efectos y recursos."
                    action={<span className="hidden text-[11px] text-violet-900/40 sm:inline">Sin botones decorativos</span>}
                  />
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { title: 'Texto y tipografías', detail: 'Efectos, curvas y degradados', icon: Sparkles },
                      { title: 'Fondos y marcos', detail: '400 fondos + marcos listos', icon: Image },
                      { title: 'Elementos y stickers', detail: 'Formas, PNG y SVG editables', icon: LayoutTemplate },
                      { title: 'Capas y ajustes', detail: 'Orden, brillo, contraste y filtros', icon: Settings },
                    ].map((tool) => {
                      const Icon = tool.icon
                      return (
                        <button
                          key={tool.title}
                          type="button"
                          onClick={() => onPick(DEFAULT_PRESET)}
                          className="genag-card rounded-2xl border border-line bg-surface-2/60 p-3 text-left transition hover:-translate-y-0.5 hover:border-accent/60"
                        >
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent/30 to-accent-2/20 text-fuchsia-200 ring-1 ring-white/10">
                            <Icon size={18} />
                          </span>
                          <span className="mt-3 block text-sm font-medium text-violet-950">{tool.title}</span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-violet-900/50">{tool.detail}</span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              </>
            )}

            {view === 'plantillas' && (
              <>
                <div className="relative z-10 mt-6 flex flex-wrap gap-1.5">
                  {(['Todas', ...TEMPLATE_CATEGORIES] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCategory(item)}
                      className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                        item === category
                          ? 'bg-gradient-to-r from-accent to-accent-2 text-violet-950 shadow-lg shadow-accent/25'
                          : 'bg-surface-2 text-violet-900 hover:bg-surface-2/70'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                  <input
                    ref={templateInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    aria-label="Importar plantilla"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (file) void importTemplateFile(file)
                    }}
                  />
                  <button
                    type="button"
                    disabled={importingTemplate}
                    onClick={() => templateInputRef.current?.click()}
                    className="ml-auto flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 py-1.5 text-sm text-violet-900 transition hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {importingTemplate ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Upload size={15} />
                    )}
                    {importingTemplate ? 'Importando…' : 'Importar plantilla'}
                  </button>
                  <input
                    ref={zipInputRef}
                    type="file"
                    accept=".zip,application/zip"
                    className="hidden"
                    aria-label="Importar ZIP de plantillas"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (file) void importTemplateZip(file)
                    }}
                  />
                  <button
                    type="button"
                    disabled={importingZip}
                    onClick={() => zipInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 py-1.5 text-sm text-violet-900 transition hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {importingZip ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Upload size={15} />
                    )}
                    {importingZip ? 'Importando…' : 'Importar ZIP'}
                  </button>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {visibleTemplates.map((template) => (
                    <TemplateCard
                      key={template.id}
                      template={template}
                      preview={(template.preview ?? templatePreviews[template.id] ?? previewOf(template.build() as DesignDocument))}
                      onOpen={() => openTemplate(template)}
                        onDelete={
                          template.id.startsWith('ct_')
                            ? () => void removeCustomTemplate(template.id)
                            : undefined
                        }
                      large
                    />
                  ))}
                </div>

                {visibleTemplates.length === 0 && (
                  <p className="mt-8 text-sm text-violet-900/50">
                    Todavía no hay plantillas en esta categoría.
                  </p>
                )}
              </>
            )}

            {(view === 'inicio' || view === 'proyectos' || view === 'favoritos') && (
              <section className={view === 'inicio' ? 'mt-12' : 'mt-6'}>
                <SectionHeading
                  title={view === 'favoritos' ? 'Tus favoritos' : 'Tus proyectos'}
                  hint={
                    loading
                      ? 'Buscando en este dispositivo…'
                      : query.trim() && visibleProjects.length !== projects.length
                        ? `${visibleProjects.length} de ${projects.length} diseños para tu búsqueda.`
                        : view === 'favoritos'
                          ? visibleProjects.length === 0
                            ? 'Todavía no marcaste ningún favorito. Tocá el corazón en un diseño.'
                            : `${visibleProjects.length} ${visibleProjects.length === 1 ? 'favorito' : 'favoritos'}.`
                          : projects.length === 0
                            ? 'Todavía no hay nada guardado.'
                            : `${projects.filter((p) => !trashedIds.includes(p.id)).length} ${projects.filter((p) => !trashedIds.includes(p.id)).length === 1 ? 'diseño guardado' : 'diseños guardados'} en este dispositivo.`
                  }
                  action={
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        aria-label="Importar diseño"
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          event.target.value = ''
                          if (file) void importProjectFile(file)
                        }}
                      />
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => fileInputRef.current?.click()}
                        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-violet-900 transition hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {importing ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <Upload size={16} />
                        )}
                        Importar
                      </button>
                      <button
                        type="button"
                        onClick={() => onPick(DEFAULT_PRESET)}
                        className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-accent to-accent-2 px-3 py-2 text-sm font-medium text-violet-950 shadow-lg shadow-accent/25 hover:opacity-95"
                      >
                        <Plus size={16} /> Nuevo diseño
                      </button>
                    </>
                  }
                />

                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => onPick(DEFAULT_PRESET)}
                    className="group flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-[#7d6b91] transition hover:border-accent/60 hover:text-violet-950"
                  >
                    <Plus size={22} />
                    <span className="text-sm">Crear diseño en blanco</span>
                    <span className="text-[11px] text-violet-100/35">1080 × 1080</span>
                  </button>

                  {visibleProjects.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      busy={busyId === project.id}
                      favorite={favoriteIds.includes(project.id)}
                      onToggleFavorite={() => toggleFavorite(project.id)}
                      onOpen={() => void openProject(project)}
                      onExport={() => void exportProject(project)}
                      onDuplicate={() => void duplicateProject(project)}
                      onRename={() => void renameProject(project)}
                      onDelete={() => void removeProject(project)}
                    />
                  ))}

                  {loading && (
                    <div className="flex h-44 items-center justify-center rounded-xl border border-line bg-surface/50 text-[#9b8ab0]">
                      <Loader2 size={20} className="animate-spin" />
                    </div>
                  )}

                  {!loading && view !== 'favoritos' && projects.length === 0 && (
                    <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface/50 px-6 text-center text-sm text-[#9b8ab0]">
                      <FolderOpen size={22} />
                      Tus diseños se guardan acá y podés abrirlos cuando quieras.
                    </div>
                  )}

                  {!loading && view === 'favoritos' && visibleProjects.length === 0 && (
                    <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface/50 px-6 text-center text-sm text-[#9b8ab0]">
                      <Heart size={22} />
                      Marcá un diseño con el corazón y aparece acá.
                    </div>
                  )}
                </div>
              </section>
            )}

            {view === 'papelera' && (
              <section className="mt-6">
                <SectionHeading
                  title="En la papelera"
                  hint={
                    trashedProjects.length === 0
                      ? 'No hay diseños mandados a la papelera.'
                      : `${trashedProjects.length} ${trashedProjects.length === 1 ? 'diseño' : 'diseños'} esperando. Restaurar no borra nada.`
                  }
                  action={<span className="hidden text-[11px] text-violet-900/40 sm:inline">Borrar para siempre pide confirmación</span>}
                />
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {trashedProjects.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      busy={false}
                      favorite={favoriteIds.includes(project.id)}
                      onToggleFavorite={() => toggleFavorite(project.id)}
                      trashed
                      onRestore={() => restoreProject(project)}
                      onDeleteForever={() => void deleteForever(project)}
                      onOpen={() => void openProject(project)}
                    />
                  ))}
                  {trashedProjects.length === 0 && (
                    <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface/50 px-6 text-center text-sm text-[#9b8ab0]">
                      <Trash2 size={22} />
                      Cuando mandes un diseño acá, podés restaurarlo o borrarlo para siempre.
                    </div>
                  )}
                </div>
              </section>
            )}
            {view === 'inicio' && (
                <section className="mt-10">
                  <div className="flex items-end justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="h-6 w-1.5 rounded-full bg-gradient-to-b from-accent to-accent-2" aria-hidden />
                      <div>
                        <h2 className="text-xl font-bold text-violet-950">Plantillas destacadas</h2>
                        <p className="mt-0.5 text-xs text-violet-900/50">Diseños listos para cambiar el texto y descargar.</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setView('plantillas')}
                      className="flex shrink-0 items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-950"
                    >
                      Ver más <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                    {FEATURED_COVERS.map((item) => {
                      const template =
                        homeTemplates.find((t) => t.name === item.name) ?? homeTemplates[0]
                      if (!template) return null
                      return (
                        <TemplateCard
                          key={item.name}
                          template={template}
                          preview={(template.preview ?? templatePreviews[template.id] ?? previewOf(template.build() as DesignDocument))}
                          coverImage={item.cover}
                          onOpen={() => openTemplate(template)}
                          onDelete={
                            template.id.startsWith('ct_')
                              ? () => void removeCustomTemplate(template.id)
                              : undefined
                          }
                        />
                      )
                    })}
                  </div>

                  <div className="mt-8">
                    <div className="flex items-center gap-3">
                      <span className="h-6 w-1.5 rounded-full bg-gradient-to-b from-accent to-accent-2" aria-hidden />
                      <h2 className="text-xl font-bold text-violet-950">Herramientas rápidas</h2>
                    </div>
                    <div className="mt-3 grid grid-cols-5 gap-2">
                      {[
                        { label: 'Editar imagen', icon: Image },
                        { label: 'Quitar fondo', icon: Sparkles },
                        { label: 'Efectos', icon: Aperture },
                        { label: 'Texto creativo', icon: Pencil },
                        { label: 'Collage', icon: LayoutTemplate },
                      ].map((tool) => {
                        const Icon = tool.icon
                        return (
                          <button
                            key={tool.label}
                            type="button"
                            onClick={() => onPick(DEFAULT_PRESET)}
                            className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-line bg-white px-1 py-3 text-violet-900 shadow-sm transition hover:-translate-y-0.5 hover:border-accent/60"
                          >
                            <Icon size={20} className="text-fuchsia-600" />
                            <span className="max-w-full truncate text-[10px] font-medium sm:text-[11px]">{tool.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="mt-6 rounded-2xl border border-violet-200 bg-gradient-to-r from-accent/15 via-accent-2/10 to-transparent p-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-accent-2 text-white shadow-lg shadow-accent/30">
                        <Sparkles size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-violet-950">GENAG IA</div>
                        <p className="text-[11px] leading-relaxed text-violet-900/55">
                          En el editor pedís un diseño en palabras y te deja 3 propuestas editables.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPick(DEFAULT_PRESET)}
                        className="flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-medium text-violet-950 shadow-sm ring-1 ring-violet-200 transition hover:bg-violet-50"
                      >
                        Probar IA <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                </section>
            )}
          </div>
        </div>
      </main>

      <nav
        aria-label="Inicio rápido"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-1 rounded-[1.75rem] border border-violet-500/40 bg-[#2a1245]/95 p-2 shadow-2xl shadow-violet-950/30 backdrop-blur lg:hidden"
      >
        {[
          { id: 'inicio' as const, label: 'Inicio', icon: HomeIcon },
          { id: 'proyectos' as const, label: 'Proyectos', icon: FolderOpen },
          { id: 'crear' as const, label: 'Crear', icon: Plus },
          { id: 'plantillas' as const, label: 'Plantillas', icon: LayoutTemplate },
          { id: 'ia' as const, label: 'IA', icon: Sparkles },
        ].map(({ id, label, icon: Icon }) => {
          const active = id === view
          const isCreate = id === 'crear'
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (isCreate) onPick(DEFAULT_PRESET)
                else if (id === 'ia') onPick(DEFAULT_PRESET)
                else setView(id)
              }}
              aria-pressed={isCreate ? undefined : active}
              className={
                isCreate
                  ? 'flex h-12 w-12 shrink-0 -translate-y-3 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accent-2 text-white shadow-xl shadow-fuchsia-600/40 ring-4 ring-[#efe9fa] transition hover:-translate-y-3.5'
                  : `flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-1.5 text-[10px] transition ${
                      active
                        ? 'bg-gradient-to-br from-accent to-accent-2 font-medium text-white shadow-lg shadow-accent/25'
                        : 'text-violet-100/65 hover:bg-white/10 hover:text-white'
                    }`
              }
            >
              <Icon size={isCreate ? 24 : 19} strokeWidth={isCreate ? 2.2 : 1.8} />
              {!isCreate && <span className="max-w-full truncate">{label}</span>}
              <span className="sr-only">{label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}

function SectionHeading({
  title,
  hint,
  action,
}: {
  title: string
  hint: string
  action: ReactNode
}) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-lg font-serif font-semibold text-violet-950">{title}</h2>
        <div className="mt-1.5 h-0.5 w-12 rounded-full bg-gradient-to-r from-accent to-accent-2" aria-hidden />
        <p className="mt-1 text-xs text-violet-900/50">{hint}</p>
      </div>
      {action}
    </div>
  )
}

function ProjectCard({
  project,
  busy,
  favorite,
  trashed = false,
  onToggleFavorite,
  onOpen,
  onExport,
  onDuplicate,
  onRename,
  onDelete,
  onRestore,
  onDeleteForever,
}: {
  project: ProjectSummary
  busy: boolean
  favorite: boolean
  trashed?: boolean
  onToggleFavorite: () => void
  onOpen: () => void
  onExport?: () => void
  onDuplicate?: () => void
  onRename?: () => void
  onDelete?: () => void
  onRestore?: () => void
  onDeleteForever?: () => void
}) {
  return (
    <div className="genag-card group relative overflow-hidden rounded-2xl border border-line bg-surface ring-1 ring-white/5 transition duration-200 hover:-translate-y-0.5 hover:border-accent/60">
      <button type="button" onClick={onOpen} className="flex w-full flex-col text-left">
        <div className="relative flex h-32 items-center justify-center overflow-hidden bg-surface-2 p-2">
          <PreviewThumb preview={project.preview} maxWidth={168} maxHeight={104} />
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/40">
              <Loader2 size={18} className="animate-spin text-violet-950" />
            </span>
          )}
        </div>
        <div className="min-w-0 px-3 py-2">
          <div className="truncate text-sm font-medium text-violet-950">{project.name}</div>
          <div className="text-[11px] text-violet-900/45">
            {project.width} × {project.height} · {dateFormat.format(new Date(project.updatedAt))}
          </div>
        </div>
      </button>
      <button
        type="button"
        title={favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
        aria-label={`${favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}: ${project.name}`}
        aria-pressed={favorite}
        onClick={(event) => {
          event.stopPropagation()
          onToggleFavorite()
        }}
        className={`absolute left-2 top-2 rounded-full p-1.5 backdrop-blur transition focus:opacity-100 ${
          favorite
            ? 'bg-fuchsia-500/90 text-violet-950 opacity-100'
            : 'bg-black/50 text-slate-200 opacity-0 hover:text-violet-950 group-hover:opacity-100'
        }`}
      >
        <Heart size={14} fill={favorite ? 'currentColor' : 'none'} />
      </button>
      {trashed ? (
        <>
          <button
            type="button"
            title="Restaurar diseño"
            aria-label={`Restaurar ${project.name}`}
            onClick={(event) => {
              event.stopPropagation()
              onRestore?.()
            }}
            className="absolute left-11 top-2 rounded-lg bg-black/50 p-1.5 text-slate-200 opacity-0 backdrop-blur transition hover:text-violet-950 focus:opacity-100 group-hover:opacity-100"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            title="Borrar para siempre"
            aria-label={`Borrar para siempre ${project.name}`}
            onClick={(event) => {
              event.stopPropagation()
              onDeleteForever?.()
            }}
            className="absolute right-2 top-2 rounded-lg bg-black/50 p-1.5 text-slate-200 opacity-0 backdrop-blur transition hover:text-rose-300 focus:opacity-100 group-hover:opacity-100"
          >
            <Trash2 size={14} />
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            title="Guardar copia (.json)"
            aria-label={`Guardar copia de ${project.name}`}
            onClick={(event) => {
              event.stopPropagation()
              onExport?.()
            }}
            className="absolute left-11 top-2 rounded-lg bg-black/50 p-1.5 text-slate-200 opacity-0 backdrop-blur transition hover:text-violet-950 focus:opacity-100 group-hover:opacity-100"
          >
            <Download size={14} />
          </button>
          <button
            type="button"
            title="Duplicar diseño"
            aria-label={`Duplicar ${project.name}`}
            onClick={(event) => {
              event.stopPropagation()
              onDuplicate?.()
            }}
            className="absolute left-20 top-2 rounded-lg bg-black/50 p-1.5 text-slate-200 opacity-0 backdrop-blur transition hover:text-violet-950 focus:opacity-100 group-hover:opacity-100"
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            title="Renombrar diseño"
            aria-label={`Renombrar ${project.name}`}
            onClick={(event) => {
              event.stopPropagation()
              onRename?.()
            }}
            className="absolute left-[7.25rem] top-2 rounded-lg bg-black/50 p-1.5 text-slate-200 opacity-0 backdrop-blur transition hover:text-violet-950 focus:opacity-100 group-hover:opacity-100"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            title="Mandar a la papelera"
            aria-label={`Mandar a la papelera ${project.name}`}
            onClick={(event) => {
              event.stopPropagation()
              onDelete?.()
            }}
            className="absolute right-2 top-2 rounded-lg bg-black/50 p-1.5 text-slate-200 opacity-0 backdrop-blur transition hover:text-rose-300 focus:opacity-100 group-hover:opacity-100"
          >
            <Trash2 size={14} />
          </button>
        </>
      )}
    </div>
  )
}

function TemplateCard({
  template,
  preview,
  onOpen,
  onDelete,
  large = false,
  coverImage,
}: {
  template: Template
  preview: Preview
  onOpen: () => void
  onDelete?: () => void
  large?: boolean
  /** Imagen de portada del ZIP (cuando la categoría la tiene). */
  coverImage?: string
}) {
  return (
    <div className="genag-card group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface ring-1 ring-white/5 transition duration-200 hover:-translate-y-0.5 hover:border-accent/60 hover:bg-white/[0.06]">
      <button type="button" onClick={onOpen} className="flex w-full flex-col text-left">
        <div
          className={`relative flex items-center justify-center overflow-hidden bg-surface-2 ${
            large ? 'h-52' : 'h-40'
          }`}
        >
          {coverImage ? (
            <img src={coverImage} alt={template.name} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <PreviewThumb preview={preview} maxWidth={large ? 200 : 150} maxHeight={large ? 180 : 136} />
          )}
          <span className="absolute bottom-2 right-2 flex h-7 items-center gap-1 rounded-full bg-white/90 px-2.5 text-[11px] font-medium text-slate-900 opacity-0 transition group-hover:opacity-100">
            Usar <ArrowRight size={12} />
          </span>
        </div>
        <div className="min-w-0 px-3 py-2">
          <div className="truncate text-sm font-medium text-violet-950">{template.name}</div>
          <div className="truncate text-[11px] text-violet-900/45">{template.category}</div>
        </div>
      </button>
      {onDelete && (
        <button
          type="button"
          title="Borrar mi plantilla"
          aria-label={`Borrar mi plantilla ${template.name}`}
          onClick={(event) => {
            event.stopPropagation()
            onDelete()
          }}
          className="absolute right-2 top-2 z-10 rounded-lg bg-black/50 p-1.5 text-slate-200 opacity-0 backdrop-blur transition hover:text-rose-300 focus:opacity-100 group-hover:opacity-100"
        >
          <Trash2 size={14} />
        </button>
      )}
    </div>
  )
}

function PresetCard({ preset, onPick }: { preset: Preset; onPick: (p: Preset) => void }) {
  const thumb = fitInBox(preset, 66, 78)

  return (
    <button
      type="button"
      onClick={() => onPick(preset)}
      className="group flex flex-col gap-2 text-left transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0"
    >
      <div className="genag-card relative flex h-28 items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface-2 transition group-hover:border-accent/60 group-hover:bg-surface">
        <div
          className="rounded-[3px] bg-gradient-to-br from-accent/40 to-accent-2/25 ring-1 ring-white/15 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.8)] transition group-hover:from-accent/50"
          style={{ width: thumb.width, height: thumb.height }}
        />
        <span className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-slate-900 opacity-0 transition group-hover:opacity-100">
          <ArrowRight size={13} />
        </span>
      </div>
      <div>
        <div className="text-sm font-medium text-violet-950">{preset.label}</div>
        <div className="text-xs text-violet-900/45">{preset.hint}</div>
      </div>
    </button>
  )
}
