import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Copy,
  Download,
  FolderOpen,
  FolderPlus,
  Home as HomeIcon,
  LayoutTemplate,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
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
  setProjectFolder,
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

type View = 'inicio' | 'plantillas' | 'proyectos'

const RAIL: Array<{ id: View | 'ia'; label: string; icon: typeof HomeIcon }> = [
  { id: 'inicio', label: 'Inicio', icon: HomeIcon },
  { id: 'plantillas', label: 'Plantillas', icon: LayoutTemplate },
  { id: 'proyectos', label: 'Proyectos', icon: FolderOpen },
  { id: 'ia', label: 'IA', icon: Sparkles },
]

const GROUPS = ['Redes', 'Impresión', 'Video'] as const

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
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('Redes')
  const [category, setCategory] = useState<TemplateCategory | 'Todas'>('Todas')
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [favoriteOnly, setFavoriteOnly] = useState(false)
  const [folderFilter, setFolderFilter] = useState('Todas')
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

  const visiblePresets = PRESETS.filter((preset) => preset.group === group)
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
  const projectFolders = [...new Set(projects.map((project) => project.folder).filter((folder): folder is string => Boolean(folder)))].sort((a, b) => a.localeCompare(b, 'es'))
  const visibleProjects = projects.filter((project) => matchesQuery(project.name, query) && (!favoriteOnly || project.favorite) && (folderFilter === 'Todas' || project.folder === folderFilter))

  async function toggleFavorite(project: ProjectSummary) {
    const favorite = !project.favorite
    setProjects((current) => current.map((item) => item.id === project.id ? { ...item, favorite } : item))
    try {
      await toggleProjectFavorite(project.id, favorite)
    } catch {
      refreshProjects()
    }
  }

  async function organizeProject(project: ProjectSummary) {
    const folder = window.prompt('Carpeta para este diseño (dejá vacío para quitarla):', project.folder ?? '')
    if (folder === null) return
    const normalized = folder.trim().slice(0, 40) || null
    setProjects((current) => current.map((item) => item.id === project.id ? { ...item, folder: normalized } : item))
    try {
      await setProjectFolder(project.id, normalized)
    } catch {
      refreshProjects()
      window.alert('No se pudo actualizar la carpeta. Probá de nuevo.')
    }
  }

  function refreshProjects() {
    listProjects()
      .then((list) => setProjects(list))
      .catch(() => {})
      .finally(() => setLoading(false))
  }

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
    if (!window.confirm(`¿Borrar "${project.name}"? No se puede recuperar.`)) return
    setProjects((current) => current.filter((item) => item.id !== project.id))
    try {
      await deleteProject(project.id)
    } catch {
      refreshProjects()
    }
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
        : '¿Qué vas a crear hoy?'

  const subtitle =
    view === 'plantillas'
      ? 'Elegí un diseño, cambiale el texto y ya tenés tu pieza lista.'
      : view === 'proyectos'
        ? 'Todo se guarda en este dispositivo, sin cuentas ni nube.'
        : 'Flyers, menús, invitaciones y publicaciones. Todo desde el celular.'

  return (
    <div className="genag-home flex h-full">
      <aside className="hidden w-[84px] shrink-0 flex-col items-center gap-1 border-r border-white/[0.06] bg-[#0d0a13]/90 py-4 shadow-[12px_0_40px_-30px_rgba(0,0,0,.9)] backdrop-blur-xl md:flex">
        <img src="/brand/genag-logo.jpg" alt="Genag Studio" className="mb-2 h-9 w-9 rounded-xl object-cover" />
        {RAIL.map(({ id, label, icon: Icon }) => {
          const active = id === view
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id !== 'ia') setView(id)
              }}
              title={id === 'ia' ? 'Próximamente' : label}
              className={`flex w-[60px] flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] transition ${
                active
                  ? 'bg-gradient-to-r from-accent to-accent-2 text-white shadow-lg shadow-accent/25'
                  : 'text-[#7d6b91] hover:bg-white/[0.06] hover:text-slate-300'
              }`}
            >
              <Icon size={19} strokeWidth={1.8} />
              {label}
            </button>
          )
        })}
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[68px] shrink-0 items-center gap-3 border-b border-white/[0.07] bg-[#0d0a13]/75 px-4 shadow-[0_10px_35px_-28px_rgba(0,0,0,.9)] backdrop-blur-xl md:px-7">
          <img src="/brand/genag-logo.jpg" alt="Genag Studio" className="h-7 w-7 rounded-lg object-cover md:hidden" />
          <nav className="hidden items-center gap-1 md:flex">
            {(['inicio', 'plantillas', 'proyectos'] as View[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setView(item)}
                className={`rounded-lg px-3 py-1.5 text-sm capitalize transition ${
                  view === item
                    ? 'bg-gradient-to-r from-accent to-accent-2 text-white shadow-lg shadow-accent/25'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <label className="hidden items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 sm:flex">
              <Search size={15} className="text-[#7d6b91]" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setQuery('')
                }}
                placeholder="Buscar diseños y plantillas…"
                aria-label="Buscar diseños y plantillas"
                className="w-40 bg-transparent text-sm text-slate-300 placeholder:text-[#9b8ab0] focus:outline-none lg:w-56"
              />
            </label>
            <button
              type="button"
              title="Cuenta"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-slate-400 hover:text-slate-100"
            >
              <User size={17} />
            </button>
          </div>
        </header>

        <div className="scroll-thin flex-1 overflow-y-auto">
          <div className="relative mx-auto w-full max-w-6xl px-4 py-8 md:px-7 md:py-10 lg:py-12">
            {view === 'inicio' && (
              <img
                src="/brand/genag-logo.jpg"
                alt=""
                aria-hidden
                className="pointer-events-none absolute right-2 top-4 hidden h-44 w-44 rounded-[2rem] object-cover opacity-0 sm:block md:right-6 md:h-56 md:w-56"
              />
            )}
            <h1 className="text-2xl font-semibold tracking-tight text-white md:text-[2rem]">
              {heading}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{subtitle}</p>

            {view === 'inicio' && (
              <section className="genag-hero relative mt-7 overflow-hidden rounded-[28px] p-6 sm:p-8 lg:p-10">
                <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-fuchsia-500/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-violet-500/15 blur-3xl" />
                <div className="relative z-10 max-w-2xl">
                  <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300/20 bg-fuchsia-300/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-fuchsia-200"><Sparkles size={13}/> Tu espacio creativo</span>
                  <h2 className="mt-5 max-w-xl text-3xl font-semibold leading-[1.08] tracking-tight text-white sm:text-4xl lg:text-5xl">Ideas que se convierten en <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-pink-300 bg-clip-text text-transparent">diseños increíbles.</span></h2>
                  <p className="mt-4 max-w-lg text-sm leading-6 text-slate-300 sm:text-base">Creá piezas visuales con personalidad. Empezá desde cero o elegí una plantilla y hacela tuya.</p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <button type="button" onClick={() => onPick(DEFAULT_PRESET)} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_35px_-12px_rgba(192,75,255,.8)] transition hover:-translate-y-0.5 hover:brightness-110"><Plus size={17}/> Crear un diseño <ArrowRight size={15}/></button>
                    <button type="button" onClick={() => setView('plantillas')} className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10"><LayoutTemplate size={16}/> Explorar plantillas</button>
                  </div>
                </div>
                <div className="pointer-events-none absolute bottom-0 right-5 hidden h-full w-[34%] items-center justify-center lg:flex">
                  <div className="relative h-64 w-52 rotate-[7deg] rounded-[24px] border border-white/20 bg-gradient-to-br from-violet-500/35 via-fuchsia-500/20 to-slate-950/80 p-3 shadow-2xl shadow-fuchsia-950/50">
                    <div className="flex h-full flex-col justify-between overflow-hidden rounded-[16px] border border-white/10 bg-[#130d1d]/80 p-4">
                      <span className="text-[9px] font-bold uppercase tracking-[.3em] text-fuchsia-200">GENAG STUDIO</span>
                      <div><div className="h-1.5 w-12 rounded-full bg-fuchsia-300/70"/><div className="mt-3 text-3xl font-black leading-none tracking-tight text-white">MAKE<br/>IT<br/><span className="text-fuchsia-300">BOLD.</span></div></div>
                      <div className="flex items-center justify-between text-[8px] tracking-widest text-slate-400"><span>CREATE · INSPIRE</span><span>01 / 01</span></div>
                    </div>
                  </div>
                  <div className="absolute right-0 top-8 h-20 w-20 rounded-2xl border border-white/15 bg-white/[0.06] backdrop-blur-xl" />
                </div>
              </section>
            )}

            {view === 'inicio' && (
              <label className="mt-6 flex max-w-2xl items-center gap-3 rounded-2xl border border-white/[0.09] bg-[#17121f]/90 px-4 py-3.5 shadow-[0_12px_35px_-25px_rgba(0,0,0,.9)] transition focus-within:border-accent/60 focus-within:shadow-[0_0_0_3px_rgba(180,92,255,.10)]">
                <Search size={18} className="shrink-0 text-[#7d6b91]" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setQuery('')
                  }}
                  placeholder="Buscar tus diseños y plantillas…"
                  aria-label="Buscar diseños y plantillas"
                  className="w-full bg-transparent text-base text-slate-300 placeholder:text-[#9b8ab0] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setQuery('')}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#7d6b91] transition hover:bg-surface-2 hover:text-slate-100"
                  >
                    <X size={14} />
                  </button>
                )}
              </label>
            )}

            {view === 'inicio' && (
              <>
                <div className="mt-6 flex flex-wrap gap-1.5">
                  {GROUPS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGroup(g)}
                      className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                        g === group
                          ? 'bg-gradient-to-r from-accent to-accent-2 text-white shadow-lg shadow-accent/25'
                          : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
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
                          ? 'bg-gradient-to-r from-accent to-accent-2 text-white shadow-lg shadow-accent/25'
                          : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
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
                    className="ml-auto flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 py-1.5 text-sm text-slate-300 transition hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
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
                    className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3.5 py-1.5 text-sm text-slate-300 transition hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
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
                  <p className="mt-8 text-sm text-[#7d6b91]">
                    Todavía no hay plantillas en esta categoría.
                  </p>
                )}
              </>
            )}

            {(view === 'inicio' || view === 'proyectos') && (
              <section className={view === 'proyectos' ? 'mt-6' : 'mt-12'}>
                <SectionHeading
                  title="Tus proyectos"
                  hint={
                    loading
                      ? 'Buscando en este dispositivo…'
                      : query.trim() && visibleProjects.length !== projects.length
                        ? `${visibleProjects.length} de ${projects.length} diseños para tu búsqueda.`
                        : projects.length === 0
                        ? 'Todavía no hay nada guardado.'
                        : `${projects.length} ${projects.length === 1 ? 'diseño guardado' : 'diseños guardados'} en este dispositivo.`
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
                        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-slate-300 transition hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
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
                        className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-accent to-accent-2 px-3 py-2 text-sm font-medium text-white shadow-lg shadow-accent/25 hover:opacity-95"
                      >
                        <Plus size={16} /> Nuevo diseño
                      </button>
                    </>
                  }
                />

                <div className="mt-3 mb-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setFavoriteOnly(false)} className={`rounded-full px-3 py-1.5 text-xs transition ${!favoriteOnly ? "bg-gradient-to-r from-accent to-accent-2 text-white" : "bg-white/[0.06] text-slate-300"}`}>Todos</button>
                  <button type="button" onClick={() => setFavoriteOnly(true)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition ${favoriteOnly ? "bg-gradient-to-r from-accent to-accent-2 text-white" : "bg-white/[0.06] text-slate-300"}`}><Star size={13}/> Favoritos</button>
                  <select aria-label="Filtrar por carpeta" value={folderFilter} onChange={(event) => setFolderFilter(event.target.value)} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-slate-300 outline-none focus:border-accent">
                    <option value="Todas">Todas las carpetas</option>
                    {projectFolders.map((folder) => <option key={folder} value={folder}>{folder}</option>)}
                  </select>
                  <span className="ml-auto text-[11px] text-[#7d6b91]"><FolderPlus size={13} className="mr-1 inline"/>Usá el icono de carpeta en un diseño para organizarlo.</span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => onPick(DEFAULT_PRESET)}
                    className="group flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-[#7d6b91] transition hover:border-accent/60 hover:text-slate-300"
                  >
                    <Plus size={22} />
                    <span className="text-sm">Crear diseño en blanco</span>
                    <span className="text-[11px] text-[#9b8ab0]">1080 × 1080</span>
                  </button>

                  {visibleProjects.map((project) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      busy={busyId === project.id}
                      onOpen={() => void openProject(project)}
                      onExport={() => void exportProject(project)}
                      onDuplicate={() => void duplicateProject(project)}
                      onRename={() => void renameProject(project)}
                      onDelete={() => void removeProject(project)}
                      onToggleFavorite={() => void toggleFavorite(project)}
                      onOrganize={() => void organizeProject(project)}
                    />
                  ))}

                  {loading && (
                    <div className="flex h-44 items-center justify-center rounded-xl border border-line bg-surface/50 text-[#9b8ab0]">
                      <Loader2 size={20} className="animate-spin" />
                    </div>
                  )}

                  {!loading && projects.length > 0 && visibleProjects.length === 0 && (
                    <div className="col-span-full rounded-xl border border-line bg-surface/50 px-6 py-8 text-center text-sm text-[#9b8ab0]">No hay favoritos todavía.</div>
                  )}

                  {!loading && projects.length === 0 && (
                    <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface/50 px-6 text-center text-sm text-[#9b8ab0]">
                      <FolderOpen size={22} />
                      Tus diseños se guardan acá y podés abrirlos cuando quieras.
                    </div>
                  )}
                </div>
              </section>
            )}
            {view === 'inicio' && (
                <section className="mt-10">
                  <SectionHeading
                    title="Plantillas para arrancar"
                    hint="Diseños listos para cambiar el texto y descargar."
                    action={
                      <button
                        type="button"
                        onClick={() => setView('plantillas')}
                        className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-100"
                      >
                        Ver todas <ArrowRight size={13} />
                      </button>
                    }
                  />
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {homeTemplates.slice(0, 4).map((template) => (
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
                      />
                    ))}
                  </div>
                </section>
            )}
          </div>
        </div>
      </main>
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
      <div>
        <h2 className="text-lg font-serif font-semibold text-slate-100">{title}</h2>
        <div className="mt-1.5 h-0.5 w-12 rounded-full bg-gradient-to-r from-accent to-accent-2" aria-hidden />
        <p className="mt-1 text-xs text-[#7d6b91]">{hint}</p>
      </div>
      {action}
    </div>
  )
}

function ProjectCard({
  project,
  busy,
  onOpen,
  onExport,
  onDuplicate,
  onRename,
  onDelete,
  onToggleFavorite,
  onOrganize,
}: {
  project: ProjectSummary
  busy: boolean
  onOpen: () => void
  onExport: () => void
  onDuplicate: () => void
  onRename: () => void
  onDelete: () => void
  onToggleFavorite: () => void
  onOrganize: () => void
}) {
  return (
    <div className="genag-card group relative overflow-hidden rounded-2xl border border-line bg-surface ring-1 ring-white/5 transition duration-200 hover:-translate-y-0.5 hover:border-accent/60">
      <button type="button" onClick={onOpen} className="flex w-full flex-col text-left">
        <div className="relative flex h-32 items-center justify-center overflow-hidden bg-surface-2 p-2">
          <PreviewThumb preview={project.preview} maxWidth={168} maxHeight={104} />
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/40">
              <Loader2 size={18} className="animate-spin text-white" />
            </span>
          )}
        </div>
        <div className="min-w-0 px-3 py-2">
          <div className="truncate text-sm font-medium text-slate-100">{project.name}</div>
          <div className="text-[11px] text-[#7d6b91]">
            {project.width} × {project.height} · {dateFormat.format(new Date(project.updatedAt))}
          </div>
          {project.folder && <div className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] text-[#c6a8e8]"><FolderOpen size={10}/><span className="truncate">{project.folder}</span></div>}
        </div>
      </button>
      <button
        type="button"
        title={project.favorite ? "Quitar de favoritos" : "Agregar a favoritos"}
        aria-label={project.favorite ? `Quitar ${project.name} de favoritos` : `Agregar ${project.name} a favoritos`}
        aria-pressed={project.favorite}
        onClick={(event) => {
          event.stopPropagation()
          onToggleFavorite()
        }}
        className={`absolute right-11 top-2 rounded-lg bg-black/50 p-1.5 backdrop-blur transition focus:opacity-100 group-hover:opacity-100 ${project.favorite ? "text-amber-300 opacity-100" : "text-slate-300 opacity-0 hover:text-amber-200"}`}
      >
        <Star size={14} fill={project.favorite ? "currentColor" : "none"} />
      </button>
      <button
        type="button"
        title={project.folder ? "Cambiar carpeta" : "Organizar en carpeta"}
        aria-label={`Organizar ${project.name} en una carpeta`}
        onClick={(event) => { event.stopPropagation(); onOrganize() }}
        className="absolute right-20 top-2 rounded-lg bg-black/50 p-1.5 text-slate-300 opacity-0 backdrop-blur transition hover:text-white focus:opacity-100 group-hover:opacity-100"
      >
        <FolderPlus size={14}/>
      </button>
      <button
        type="button"
        title="Guardar copia (.json)"
        aria-label={`Guardar copia de ${project.name}`}
        onClick={(event) => {
          event.stopPropagation()
          onExport()
        }}
        className="absolute left-2 top-2 rounded-lg bg-black/50 p-1.5 text-slate-300 opacity-0 backdrop-blur transition hover:text-white focus:opacity-100 group-hover:opacity-100"
      >
        <Download size={14} />
      </button>
      <button
        type="button"
        title="Duplicar diseño"
        aria-label={`Duplicar ${project.name}`}
        onClick={(event) => {
          event.stopPropagation()
          onDuplicate()
        }}
        className="absolute left-11 top-2 rounded-lg bg-black/50 p-1.5 text-slate-300 opacity-0 backdrop-blur transition hover:text-white focus:opacity-100 group-hover:opacity-100"
      >
        <Copy size={14} />
      </button>
      <button
        type="button"
        title="Renombrar diseño"
        aria-label={`Renombrar ${project.name}`}
        onClick={(event) => {
          event.stopPropagation()
          onRename()
        }}
        className="absolute left-20 top-2 rounded-lg bg-black/50 p-1.5 text-slate-300 opacity-0 backdrop-blur transition hover:text-white focus:opacity-100 group-hover:opacity-100"
      >
        <Pencil size={14} />
      </button>
      <button
        type="button"
        title="Borrar diseño"
        aria-label={`Borrar ${project.name}`}
        onClick={(event) => {
          event.stopPropagation()
          onDelete()
        }}
        className="absolute right-2 top-2 rounded-lg bg-black/50 p-1.5 text-slate-300 opacity-0 backdrop-blur transition hover:text-rose-400 focus:opacity-100 group-hover:opacity-100"
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}

function TemplateCard({
  template,
  preview,
  onOpen,
  onDelete,
  large = false,
}: {
  template: Template
  preview: Preview
  onOpen: () => void
  onDelete?: () => void
  large?: boolean
}) {
  return (
    <div className="genag-card group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface ring-1 ring-white/5 transition duration-200 hover:-translate-y-0.5 hover:border-accent/60 hover:bg-surface-2/40">
      <button type="button" onClick={onOpen} className="flex w-full flex-col text-left">
        <div
          className={`relative flex items-center justify-center overflow-hidden bg-surface-2 ${
            large ? 'h-52' : 'h-40'
          }`}
        >
          <PreviewThumb preview={preview} maxWidth={large ? 200 : 150} maxHeight={large ? 180 : 136} />
          <span className="absolute bottom-2 right-2 flex h-7 items-center gap-1 rounded-full bg-white/90 px-2.5 text-[11px] font-medium text-slate-900 opacity-0 transition group-hover:opacity-100">
            Usar <ArrowRight size={12} />
          </span>
        </div>
        <div className="min-w-0 px-3 py-2">
          <div className="truncate text-sm font-medium text-slate-100">{template.name}</div>
          <div className="truncate text-[11px] text-[#7d6b91]">{template.category}</div>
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
          className="absolute right-2 top-2 z-10 rounded-lg bg-black/50 p-1.5 text-slate-300 opacity-0 backdrop-blur transition hover:text-rose-400 focus:opacity-100 group-hover:opacity-100"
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
      <div className="genag-card relative flex h-32 items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface-2 transition group-hover:border-accent/60 group-hover:bg-surface">
        <div
          className="rounded-[3px] bg-gradient-to-br from-accent/30 to-accent-2/20 ring-1 ring-white/10 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.8)] transition group-hover:from-accent/40"
          style={{ width: thumb.width, height: thumb.height }}
        />
        <span className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-slate-900 opacity-0 transition group-hover:opacity-100">
          <ArrowRight size={13} />
        </span>
      </div>
      <div>
        <div className="text-sm font-medium text-slate-100">{preset.label}</div>
        <div className="text-xs text-[#7d6b91]">{preset.hint}</div>
      </div>
    </button>
  )
}
