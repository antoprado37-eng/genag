import type { DesignDocument } from '../document/schema'

const DB_NAME = 'estudio'
const DB_VERSION = 1
const STORE = 'documentos'
const CURRENT_KEY = 'actual'
const PROJECT_PREFIX = 'proyecto:'

type StoredRecord = {
  key: string
  updatedAt: number
  doc?: DesignDocument
}

export type ProjectPreviewNode = {
  type: 'text' | 'rect' | 'ellipse' | 'image'
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  fill?: string
  radius?: number
  text?: string
  fontSize?: number
}

export type ProjectPreview = {
  background: string
  width: number
  height: number
  nodes: ProjectPreviewNode[]
}

export type ProjectSummary = {
  id: string
  name: string
  width: number
  height: number
  updatedAt: number
  preview: ProjectPreview
}

const projectKey = (id: string): string => `${PROJECT_PREFIX}${id}`

function previewOf(doc: DesignDocument): ProjectPreview {
  const page = doc.pages[0]
  return {
    background: page?.background ?? '#ffffff',
    width: page?.width ?? 1080,
    height: page?.height ?? 1080,
    nodes: (page?.nodes ?? []).slice(0, 40).map((node) => ({
      type: node.type,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      rotation: node.rotation,
      opacity: node.opacity,
      fill: node.type === 'image' ? undefined : node.fill,
      radius: node.type === 'rect' ? node.radius : undefined,
      text: node.type === 'text' ? node.text : undefined,
      fontSize: node.type === 'text' ? node.fontSize : undefined,
    })),
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir IndexedDB'))
  })
}

/** Guarda el diseño actual y su copia en la lista de proyectos (sin nube, sin costo). */
export async function saveCurrent(doc: DesignDocument): Promise<void> {
  const db = await openDb()
  const updatedAt = Date.now()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    store.put({ key: CURRENT_KEY, updatedAt, doc })
    store.put({ key: projectKey(doc.id), updatedAt, doc })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar'))
    tx.onabort = () => reject(tx.error ?? new Error('Guardado cancelado'))
  })
  db.close()
}

export async function loadCurrent(): Promise<DesignDocument | null> {
  const db = await openDb()
  const record = await new Promise<StoredRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(CURRENT_KEY)
    request.onsuccess = () => resolve(request.result as StoredRecord | undefined)
    request.onerror = () => reject(request.error ?? new Error('No se pudo leer'))
  })
  db.close()
  return record?.doc ?? null
}

export async function clearCurrent(): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(CURRENT_KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo borrar'))
  })
  db.close()
}

/** Lista los diseños guardados, del más reciente al más viejo. */
export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await openDb()
  const records = await new Promise<StoredRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result as StoredRecord[])
    request.onerror = () => reject(request.error ?? new Error('No se pudo leer la lista'))
  })
  db.close()

  const byId = new Map<string, ProjectSummary>()
  let current: ProjectSummary | null = null

  for (const record of records) {
    const doc = record.doc
    if (!doc || doc.id === 'vacio' || !doc.pages[0]) continue
    const summary: ProjectSummary = {
      id: doc.id,
      name: doc.name,
      width: doc.pages[0].width,
      height: doc.pages[0].height,
      updatedAt: record.updatedAt,
      preview: previewOf(doc),
    }
    if (record.key === CURRENT_KEY) {
      current = summary
      continue
    }
    if (!record.key.startsWith(PROJECT_PREFIX)) continue
    const previous = byId.get(summary.id)
    if (!previous || previous.updatedAt < summary.updatedAt) byId.set(summary.id, summary)
  }

  // Compatibilidad: un diseño guardado antes de existir la lista de proyectos
  // aparece igual, sin obligar a migrar nada a mano.
  if (current && !byId.has(current.id)) byId.set(current.id, current)

  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Devuelve el documento completo de un proyecto guardado. */
export async function loadProject(id: string): Promise<DesignDocument | null> {
  const db = await openDb()
  const records = await new Promise<(StoredRecord | undefined)[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const store = tx.objectStore(STORE)
    const project = store.get(projectKey(id))
    const current = store.get(CURRENT_KEY)
    const result: (StoredRecord | undefined)[] = []
    project.onsuccess = () => (result[0] = project.result as StoredRecord | undefined)
    current.onsuccess = () => (result[1] = current.result as StoredRecord | undefined)
    tx.oncomplete = () => resolve(result)
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo abrir el proyecto'))
  })
  db.close()

  const [project, current] = records
  if (project?.doc) return project.doc
  if (current?.doc && current.doc.id === id) return current.doc
  return null
}

export async function deleteProject(id: string): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    store.delete(projectKey(id))
    const current = store.get(CURRENT_KEY)
    current.onsuccess = () => {
      const record = current.result as StoredRecord | undefined
      if (record?.doc?.id === id) store.delete(CURRENT_KEY)
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo borrar el proyecto'))
  })
  db.close()
}
