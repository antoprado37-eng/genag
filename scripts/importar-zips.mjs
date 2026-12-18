/**
 * GENAG — importador de ZIPs de packs (Etapa: biblioteca).
 *
 * Uso:
 *   node scripts/importar-zips.mjs <zip...>            (simulacro: no toca nada)
 *   node scripts/importar-zips.mjs <zip...> --apply    (copia los archivos nuevos)
 *
 * Qué hace:
 * 1. Lee el ZIP (sin dependencias: registro central + inflate de zlib).
 * 2. Extrae imágenes a un staging temporal y calcula su sha256.
 * 3. Compara contra lo que ya hay en public/packs: duplicados exactos
 *    se saltan; nombres en conflicto (mismo destino, otro contenido)
 *    se reportan y NO se sobrescriben.
 * 4. Con --apply copia los nuevos a public/packs/... y actualiza
 *    public/packs-manifest.json (entradas nuevas; las existentes
 *    conservan avg/bbox ya medidos).
 *
 * Después de importar: `node scripts/dimensiones-packs.mjs` para las
 * medidas y el script de navegador `scripts/analizar-assets.js` para
 * color promedio / caja del sujeto. Ver CONTINUAR.md.
 */
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
  copyFileSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC_PACKS = join(ROOT, 'public', 'packs')
const MANIFEST_PATH = join(ROOT, 'public', 'packs-manifest.json')
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg)$/i

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const zipPaths = args.filter((a) => !a.startsWith('--'))
if (zipPaths.length === 0) {
  console.error('Uso: node scripts/importar-zips.mjs <zip...> [--apply]')
  process.exit(1)
}

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex')

function walkImages(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkImages(full, base, out)
    else if (IMAGE_EXT.test(entry.name)) out.push(full)
  }
  return out
}

/** hash -> [rutas] de todo lo ya importado (para deduplicar). */
function existingHashes() {
  const byHash = new Map()
  for (const file of walkImages(PUBLIC_PACKS)) {
    const hash = sha256(readFileSync(file))
    const list = byHash.get(hash) ?? []
    list.push(file)
    byHash.set(hash, list)
  }
  return byHash
}

function readZip(filePath) {
  const buffer = readFileSync(filePath)
  // Buscar el End Of Central Directory desde el final.
  let eocd = -1
  const scanFrom = Math.max(0, buffer.length - 65536)
  for (let i = buffer.length - 22; i >= scanFrom; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('No es un ZIP válido (sin registro central)')
  const total = buffer.readUInt16LE(eocd + 10)
  const cdOffset = buffer.readUInt32LE(eocd + 16)
  const entries = []
  let offset = cdOffset
  for (let i = 0; i < total; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error('Registro central corrupto')
    const method = buffer.readUInt16LE(offset + 10)
    const compSize = buffer.readUInt32LE(offset + 20)
    const nameLen = buffer.readUInt16LE(offset + 28)
    const extraLen = buffer.readUInt16LE(offset + 30)
    const commentLen = buffer.readUInt16LE(offset + 32)
    const localOffset = buffer.readUInt32LE(offset + 42)
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLen).replace(/\\/g, '/')
    entries.push({ name, method, compSize, localOffset })
    offset += 46 + nameLen + extraLen + commentLen
  }
  return entries.map((entry) => {
    const localNameLen = buffer.readUInt16LE(entry.localOffset + 26)
    const localExtraLen = buffer.readUInt16LE(entry.localOffset + 28)
    const dataStart = entry.localOffset + 30 + localNameLen + localExtraLen
    const compressed = buffer.subarray(dataStart, dataStart + entry.compSize)
    const data = entry.method === 8 ? inflateRawSync(compressed) : Buffer.from(compressed)
    return { name: entry.name, data }
  })
}

/** Destino público (relativo a public/) según el camino dentro del ZIP. Null = no es asset (ej. vista previa en la raíz). */
function destRelFor(entryName) {
  const norm = entryName.replace(/^\.\//, '')
  const packsAt = norm.indexOf('packs/')
  if (packsAt >= 0) return norm.slice(packsAt)
  for (const segment of ['elementos/', 'fondos/', 'marcos/']) {
    const at = norm.indexOf(segment)
    if (at >= 0) return `packs/${norm.slice(at)}`
  }
  return null
}

const FOLDER_LABELS = { elementos: 'Elementos', fondos: 'Fondos', marcos: 'Marcos' }

function manifestEntryFor(url) {
  const parts = url.split('/')
  const folderSegment = parts[2] ?? ''
  const folder = FOLDER_LABELS[folderSegment] ?? folderSegment
  const pack = parts[3] && parts.length > 4 ? parts[3] : undefined
  const file = parts[parts.length - 1] ?? url
  const name = file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim()
  const search = `${folder.toLowerCase()} ${pack ?? ''} ${url} ${name}`
    .replace(/\s+/g, ' ')
    .trim()
  return { url, name, folder, ...(pack ? { pack } : {}), search }
}

function rebuildManifest() {
  const existing = new Map()
  if (existsSync(MANIFEST_PATH)) {
    for (const entry of JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))) {
      existing.set(entry.url, entry)
    }
  }
  const files = walkImages(PUBLIC_PACKS)
    .map((file) => file.slice(join(ROOT, 'public')).split(sep).join('/').replace(/^\//, ''))
    .sort()
  const order = { Elementos: 0, Fondos: 1, Marcos: 2 }
  const entries = files.map((url) => {
    const prev = existing.get(url)
    return prev ?? manifestEntryFor(url)
  })
  entries.sort((a, b) => {
    const byFolder = (order[a.folder] ?? 9) - (order[b.folder] ?? 9)
    return byFolder !== 0 ? byFolder : a.url.localeCompare(b.url)
  })
  writeFileSync(MANIFEST_PATH, JSON.stringify(entries))
  return entries.length
}

// --- Ejecución -------------------------------------------------------------

const known = existingHashes()
const duplicateGroups = [...known.values()].filter((list) => list.length > 1)
console.log(
  `Ya hay ${[...known.values()].reduce((n, l) => n + l.length, 0)} archivos en public/packs ` +
    `(${known.size} contenidos únicos, ${duplicateGroups.length} grupos duplicados).`,
)

const staging = join(tmpdir(), 'genag-import')
rmSync(staging, { recursive: true, force: true })
mkdirSync(staging, { recursive: true })

let totalNew = 0
let totalDup = 0
let totalConflict = 0
let totalSkipped = 0

for (const zipPath of zipPaths) {
  const entries = readZip(resolve(zipPath))
  const images = entries.filter(
    (e) => IMAGE_EXT.test(e.name) && !e.name.includes('__MACOSX') && !e.name.endsWith('/'),
  )
  let added = 0
  let dup = 0
  let conflicts = 0
  let skipped = 0
  for (const entry of images) {
    if (entry.name.split('/').includes('..')) continue
    const staged = join(staging, entry.name)
    mkdirSync(dirname(staged), { recursive: true })
    writeFileSync(staged, entry.data)

    const hash = sha256(entry.data)
    if (known.has(hash)) {
      dup += 1
      continue
    }
    const destRel = destRelFor(entry.name)
    if (!destRel) {
      skipped += 1
      continue
    }
    const dest = join(ROOT, 'public', destRel)
    if (existsSync(dest)) {
      conflicts += 1
      console.log(`  CONFLICTO (existe con otro contenido, no se toca): ${destRel}`)
      continue
    }
    known.set(hash, [dest])
    added += 1
    if (apply) {
      mkdirSync(dirname(dest), { recursive: true })
      copyFileSync(staged, dest)
    }
  }
  totalNew += added
  totalDup += dup
  totalConflict += conflicts
  totalSkipped += skipped
  console.log(
    `${zipPath}: ${images.length} imágenes → ${added} nuevas, ${dup} duplicadas ya presentes, ${conflicts} conflictos, ${skipped} no-asset (vista previa/readme).`,
  )
}

console.log(
  apply
    ? `\nCopiados ${totalNew} archivos nuevos a public/packs.`
    : `\nSIMULACRO: ${totalNew} archivos nuevos se copiarían (usá --apply para hacerlo). Nada se escribió en public/.`,
)
console.log(`Duplicadas saltadas: ${totalDup} · Conflictos: ${totalConflict} · No-asset: ${totalSkipped}`)

if (apply && totalNew > 0) {
  const count = rebuildManifest()
  console.log(`Manifiesto actualizado: ${count} entradas en packs-manifest.json.`)
  console.log('Siguen: node scripts/dimensiones-packs.mjs y scripts/analizar-assets.js')
}
