import type { DesignDocument } from '../document/schema'
import { previewOf, type Preview } from '../preview'

const DB_NAME = 'estudio'
const DB_VERSION = 1
const STORE = 'documentos'
const CURRENT_KEY = 'actual'
const PROJECT_PREFIX = 'proyecto:'
const ASSET_PREFIX = 'activo:'
const SNAPSHOT_PREFIX = 'snap:'
const TEMPLATE_PREFIX = 'plantilla:'
const FAVORITE_PREFIX = 'favorito:'
const FOLDER_PREFIX = 'carpeta:'
const BRAND_KIT_KEY = 'marca:principal'
const MAX_SNAPSHOTS_PER_DESIGN = 8

type StoredRecord = {
  key: string
  updatedAt: number
  doc?: DesignDocument
  template?: CustomTemplate
  asset?: StoredAsset
  favorite?: boolean
  folder?: string
  brandKit?: BrandKit
}

export type ProjectSummary = {
  id: string
  name: string
  width: number
  height: number
  updatedAt: number
  preview: Preview
  favorite: boolean
  folder: string | null
}

const projectKey = (id: string): string => `${PROJECT_PREFIX}${id}`

/** Imagen guardada en la librería del dispositivo, lista para reutilizar. */
export type StoredAsset = {
  id: string
  name: string
  src: string
  width: number
  height: number
  updatedAt: number
}

/** Identidad reutilizable de una marca, guardada solo en este dispositivo. */
export type BrandKit = {
  name: string
  colors: string[]
  fonts: string[]
  logoAssetId: string | null
}

const assetKey = (id: string): string => `${ASSET_PREFIX}${id}`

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

/** Guarda un proyecto en la lista, sin cambiar cuál es el diseño actual. */
export async function saveProject(doc: DesignDocument): Promise<void> {
  const db = await openDb()
  const updatedAt = Date.now()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({ key: projectKey(doc.id), updatedAt, doc })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar'))
    tx.onabort = () => reject(tx.error ?? new Error('Guardado cancelado'))
  })
  db.close()
}

/** Guarda una imagen en la librería del dispositivo (sin nube, sin costo). */
export async function saveAsset(asset: Omit<StoredAsset, 'updatedAt'>): Promise<void> {
  const db = await openDb()
  const updatedAt = Date.now()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({ key: assetKey(asset.id), updatedAt, asset: { ...asset, updatedAt } })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar la imagen'))
    tx.onabort = () => reject(tx.error ?? new Error('Guardado cancelado'))
  })
  db.close()
}

/** Guarda el kit de marca localmente, sin cuenta ni servicio externo. */
export async function saveBrandKit(brandKit: BrandKit): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({ key: BRAND_KIT_KEY, updatedAt: Date.now(), brandKit })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar el kit de marca'))
    tx.onabort = () => reject(tx.error ?? new Error('Guardado cancelado'))
  })
  db.close()
}

/** Recupera el kit de marca del dispositivo. */
export async function loadBrandKit(): Promise<BrandKit | null> {
  const db = await openDb()
  const record = await new Promise<StoredRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(BRAND_KIT_KEY)
    request.onsuccess = () => resolve(request.result as StoredRecord | undefined)
    request.onerror = () => reject(request.error ?? new Error('No se pudo leer el kit de marca'))
  })
  db.close()
  return record?.brandKit ?? null
}

/** Lista las imágenes guardadas, de la más reciente a la más vieja. */
export async function listAssets(): Promise<StoredAsset[]> {
  const db = await openDb()
  const records = await new Promise<Array<{ key: string; updatedAt: number; asset?: StoredAsset }>>(
    (resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const request = tx.objectStore(STORE).getAll()
      request.onsuccess = () => resolve(request.result as typeof records)
      request.onerror = () => reject(request.error ?? new Error('No se pudo leer la librería'))
    },
  )
  db.close()
  return records
    .filter((record) => record.key.startsWith(ASSET_PREFIX) && record.asset)
    .map((record) => ({ ...record.asset!, updatedAt: record.updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Borra una imagen de la librería. Los diseños que la usan no se tocan. */
export async function deleteAsset(id: string): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(assetKey(id))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo borrar la imagen'))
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

  const favorites = new Set(records.filter((record) => record.key.startsWith(FAVORITE_PREFIX) && record.favorite).map((record) => record.key.slice(FAVORITE_PREFIX.length)))
  const folders = new Map(records.filter((record) => record.key.startsWith(FOLDER_PREFIX) && record.folder).map((record) => [record.key.slice(FOLDER_PREFIX.length), record.folder!]))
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
      favorite: favorites.has(doc.id),
      folder: folders.get(doc.id) ?? null,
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

/** Marca o desmarca un proyecto como favorito, sin modificar el diseño. */
export async function toggleProjectFavorite(id: string, favorite: boolean): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    const key = FAVORITE_PREFIX + id
    if (favorite) store.put({ key, updatedAt: Date.now(), favorite: true })
    else store.delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo actualizar el favorito'))
    tx.onabort = () => reject(tx.error ?? new Error('Actualización cancelada'))
  })
  db.close()
}

/** Asigna un proyecto a una carpeta local o lo deja sin carpeta. */
export async function setProjectFolder(id: string, folder: string | null): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    const key = FOLDER_PREFIX + id
    const name = folder?.trim().slice(0, 40)
    if (name) store.put({ key, updatedAt: Date.now(), folder: name })
    else store.delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo mover el proyecto'))
    tx.onabort = () => reject(tx.error ?? new Error('Movimiento cancelado'))
  })
  db.close()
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

export type SnapshotSummary = {
  key: string
  createdAt: number
  name: string
  width: number
  height: number
}

/** Guarda una versión del diseño para poder volver atrás si hace falta. */
export async function saveSnapshot(doc: DesignDocument): Promise<SnapshotSummary> {
  const createdAt = Date.now()
  const key = `${SNAPSHOT_PREFIX}${doc.id}:${createdAt}`
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({ key, updatedAt: createdAt, doc })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar la versión'))
    tx.onabort = () => reject(tx.error ?? new Error('Guardado cancelado'))
  })
  db.close()

  // Se quedan solo las últimas versiones de este diseño.
  const existing = await listSnapshots(doc.id)
  for (const extra of existing.slice(MAX_SNAPSHOTS_PER_DESIGN)) {
    await deleteSnapshot(extra.key)
  }

  return {
    key,
    createdAt,
    name: doc.name,
    width: doc.pages[0]?.width ?? 0,
    height: doc.pages[0]?.height ?? 0,
  }
}

/** Lista las versiones guardadas de un diseño, de la más nueva a la más vieja. */
export async function listSnapshots(docId: string): Promise<SnapshotSummary[]> {
  const db = await openDb()
  const records = await new Promise<StoredRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result as StoredRecord[])
    request.onerror = () => reject(request.error ?? new Error('No se pudieron leer las versiones'))
  })
  db.close()

  const prefix = `${SNAPSHOT_PREFIX}${docId}:`
  return records
    .filter((record) => record.key.startsWith(prefix) && record.doc)
    .map((record) => ({
      key: record.key,
      createdAt: record.updatedAt,
      name: record.doc!.name,
      width: record.doc!.pages[0]?.width ?? 0,
      height: record.doc!.pages[0]?.height ?? 0,
    }))
    .sort((a, b) => b.createdAt - a.createdAt)
}

/** Devuelve el documento completo de una versión guardada. */
export async function loadSnapshot(key: string): Promise<DesignDocument | null> {
  const db = await openDb()
  const record = await new Promise<StoredRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(key)
    request.onsuccess = () => resolve(request.result as StoredRecord | undefined)
    request.onerror = () => reject(request.error ?? new Error('No se pudo leer la versión'))
  })
  db.close()
  return record?.doc ?? null
}

export async function deleteSnapshot(key: string): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo borrar la versión'))
  })
  db.close()
}

export type CustomTemplate = {
  id: string
  name: string
  category: string
  doc: DesignDocument
  updatedAt: number
}

/** Guarda un diseño como plantilla personalizada, para reutilizarlo. */
export async function saveCustomTemplate(
  template: Omit<CustomTemplate, 'updatedAt'>,
): Promise<CustomTemplate> {
  const updatedAt = Date.now()
  const stored: CustomTemplate = { ...template, updatedAt }
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({ key: `${TEMPLATE_PREFIX}${template.id}`, updatedAt, template: stored })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar la plantilla'))
    tx.onabort = () => reject(tx.error ?? new Error('Guardado cancelado'))
  })
  db.close()
  return stored
}

/** Lista las plantillas personalizadas, de la más nueva a la más vieja. */
export async function listCustomTemplates(): Promise<CustomTemplate[]> {
  const db = await openDb()
  const records = await new Promise<StoredRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result as StoredRecord[])
    request.onerror = () => reject(request.error ?? new Error('No se pudieron leer las plantillas'))
  })
  db.close()
  return records
    .filter((record) => record.key.startsWith(TEMPLATE_PREFIX) && record.template)
    .map((record) => record.template!)
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(`${TEMPLATE_PREFIX}${id}`)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo borrar la plantilla'))
  })
  db.close()
}


/** Clip de video guardado como Blob en IndexedDB; el documento solo conserva su ID. */
export type StoredVideoAsset = {
  id: string
  name: string
  blob: Blob
  mimeType: string
  duration: number
  width: number
  height: number
  updatedAt: number
}

const videoAssetKey = (id: string): string => `video:${id}`

/** Guarda el archivo original sin convertirlo a base64 ni inflar el documento. */
export async function saveVideoAsset(
  asset: Omit<StoredVideoAsset, 'updatedAt'>,
): Promise<void> {
  const db = await openDb()
  const updatedAt = Date.now()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({
      key: videoAssetKey(asset.id),
      updatedAt,
      video: { ...asset, updatedAt },
    })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar el video'))
    tx.onabort = () => reject(tx.error ?? new Error('Guardado del video cancelado'))
  })
  db.close()
}

/** Recupera el archivo original para reproducirlo o exportarlo. */
export async function loadVideoAsset(id: string): Promise<StoredVideoAsset | null> {
  const db = await openDb()
  const record = await new Promise<{ video?: StoredVideoAsset } | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(videoAssetKey(id))
    request.onsuccess = () => resolve(request.result as { video?: StoredVideoAsset } | undefined)
    request.onerror = () => reject(request.error ?? new Error('No se pudo leer el video'))
  })
  db.close()
  return record?.video ?? null
}

/** Lista los clips importados en este dispositivo. */
export async function listVideoAssets(): Promise<StoredVideoAsset[]> {
  const db = await openDb()
  const records = await new Promise<Array<{ key: string; video?: StoredVideoAsset }>>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result as typeof records)
    request.onerror = () => reject(request.error ?? new Error('No se pudo leer la biblioteca de videos'))
  })
  db.close()
  return records
    .filter((record) => record.key.startsWith('video:') && record.video)
    .map((record) => record.video!)
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Elimina el archivo de la biblioteca; no modifica proyectos ya guardados. */
export async function deleteVideoAsset(id: string): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(videoAssetKey(id))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo borrar el video'))
  })
  db.close()
}
