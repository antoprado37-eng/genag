import type { DesignDocument } from '../document/schema'

const DB_NAME = 'estudio'
const DB_VERSION = 1
const STORE = 'documentos'
const CURRENT_KEY = 'actual'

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

/** Guarda el diseño actual en el dispositivo (sin nube, sin costo). */
export async function saveCurrent(doc: DesignDocument): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put({ key: CURRENT_KEY, updatedAt: Date.now(), doc })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('No se pudo guardar'))
    tx.onabort = () => reject(tx.error ?? new Error('Guardado cancelado'))
  })
  db.close()
}

export async function loadCurrent(): Promise<DesignDocument | null> {
  const db = await openDb()
  const record = await new Promise<{ doc?: DesignDocument } | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(CURRENT_KEY)
    request.onsuccess = () => resolve(request.result as { doc?: DesignDocument } | undefined)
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
