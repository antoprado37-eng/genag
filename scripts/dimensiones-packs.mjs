/**
 * GENAG IA — Etapa 2: dimensiones reales de los assets del manifiesto.
 *
 * Lee SOLO los encabezados de cada archivo (PNG: IHDR + chunks hasta
 * el primer IDAT; JPEG: marcadores hasta el primer SOF; SVG: atributos
 * width/height o viewBox) y escribe `width`/`height` (y `alpha: true`
 * en PNG con canal alfa o chunk tRNS) en public/packs-manifest.json.
 * No decodifica ninguna imagen completa.
 *
 * Uso: node scripts/dimensiones-packs.mjs
 */
import { closeSync, existsSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const MANIFEST = join(ROOT, 'public', 'packs-manifest.json')

function readHead(filePath, bytes) {
  const fd = openSync(filePath, 'r')
  try {
    const buffer = Buffer.alloc(bytes)
    const read = readSync(fd, buffer, 0, bytes, 0)
    return buffer.subarray(0, read)
  } finally {
    closeSync(fd)
  }
}

function measurePng(head) {
  // Firma PNG + IHDR: ancho/alto BE-32 en 16..24, color type en 25.
  if (head.length < 33 || head.readUInt32BE(0) !== 0x89504e47) return null
  const width = head.readUInt32BE(16)
  const height = head.readUInt32BE(20)
  const colorType = head[25]
  let alpha = colorType === 4 || colorType === 6
  // Barrido de chunks hasta IDAT buscando tRNS (transparencia en paleta/gray/rgb).
  let offset = 8
  while (!alpha && offset + 12 <= head.length) {
    const length = head.readUInt32BE(offset)
    const type = head.toString('ascii', offset + 4, offset + 8)
    if (type === 'tRNS') alpha = true
    if (type === 'IDAT') break
    offset += 12 + length
  }
  return { width, height, alpha }
}

const JPEG_SOF = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
])

function measureJpeg(head) {
  if (head.length < 4 || head[0] !== 0xff || head[1] !== 0xd8) return null
  let offset = 2
  while (offset + 4 <= head.length) {
    if (head[offset] !== 0xff) {
      offset += 1
      continue
    }
    const marker = head[offset + 1]
    // Marcadores sin longitud (RSTn, SOI, EOI, TEM).
    if ((marker >= 0xd0 && marker <= 0xd9) || marker === 0x01) {
      offset += 2
      continue
    }
    const length = head.readUInt16BE(offset + 2)
    if (length < 2) break
    if (JPEG_SOF.has(marker) && offset + 9 <= head.length) {
      return { width: head.readUInt16BE(offset + 7), height: head.readUInt16BE(offset + 5) }
    }
    offset += 2 + length
  }
  return null
}

function measureSvg(text) {
  const tag = text.match(/<svg\b[^>]*>/i)
  if (!tag) return null
  const attrs = tag[0]
  const num = (name) => {
    const match = attrs.match(new RegExp(`${name}\\s*=\\s*["']([0-9]*\\.?[0-9]+)`, 'i'))
    return match ? Number.parseFloat(match[1]) : null
  }
  let width = num('width')
  let height = num('height')
  if (!(width > 0 && height > 0)) {
    const viewBox = attrs.match(/viewBox\s*=\s*["']([^"']+)["']/i)
    const parts = viewBox?.[1]?.trim().split(/[\s,]+/).map(Number) ?? []
    const vbW = parts.length === 4 ? parts[2] : null
    const vbH = parts.length === 4 ? parts[3] : null
    if (vbW > 0 && vbH > 0) {
      width = width > 0 ? width : vbW
      height = height > 0 ? height : width > 0 && !(num('height') > 0) ? Math.round((width * vbH) / vbW) : vbH
    }
  }
  if (!(width > 0 && height > 0)) return null
  return { width: Math.round(width), height: Math.round(height) }
}

function measure(filePath, url) {
  const lower = url.toLowerCase()
  try {
    if (lower.endsWith('.png')) return measurePng(readHead(filePath, 1024 * 1024))
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return measureJpeg(readHead(filePath, 256 * 1024))
    if (lower.endsWith('.svg')) return measureSvg(readHead(filePath, 128 * 1024).toString('utf8'))
  } catch {
    return null
  }
  return null
}

const items = JSON.parse(readFileSync(MANIFEST, 'utf8'))
const stats = { total: items.length, measured: 0, missing: [], alpha: 0, png: 0, jpg: 0, svg: 0 }

const enriched = items.map((item) => {
  const { width: _oldW, height: _oldH, alpha: _oldA, ...rest } = item
  const filePath = join(ROOT, 'public', item.url)
  const found = existsSync(filePath) ? measure(filePath, item.url) : null
  if (item.url.toLowerCase().endsWith('.png')) stats.png += 1
  else if (item.url.toLowerCase().endsWith('.svg')) stats.svg += 1
  else stats.jpg += 1
  if (!found) {
    stats.missing.push(item.url)
    return rest
  }
  stats.measured += 1
  if (found.alpha) stats.alpha += 1
  return {
    ...rest,
    width: found.width,
    height: found.height,
    ...(found.alpha ? { alpha: true } : {}),
  }
})

writeFileSync(MANIFEST, JSON.stringify(enriched))
console.log(
  `Medidos ${stats.measured}/${stats.total} (png ${stats.png}, jpg ${stats.jpg}, svg ${stats.svg}), con alpha ${stats.alpha}, sin medida ${stats.missing.length}`,
)
for (const url of stats.missing.slice(0, 20)) console.log('SIN MEDIDA:', url)
