export type PreparedImage = {
  src: string
  width: number
  height: number
}

const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_DIMENSION = 2048

/**
 * Recorte para que una foto llene una caja (como fondo de un marco):
 * recorta el sobrante simétricamente en vez de dejar huecos.
 */
export function coverCropFor(
  boxWidth: number,
  boxHeight: number,
  srcWidth: number,
  srcHeight: number,
): { left: number; top: number; right: number; bottom: number } {
  if (boxWidth <= 0 || boxHeight <= 0 || srcWidth <= 0 || srcHeight <= 0) {
    return { left: 0, top: 0, right: 0, bottom: 0 }
  }
  const boxAspect = boxWidth / boxHeight
  const srcAspect = srcWidth / srcHeight
  if (srcAspect > boxAspect) {
    const side = (1 - boxAspect / srcAspect) / 2
    return { left: side, top: 0, right: side, bottom: 0 }
  }
  const side = (1 - srcAspect / boxAspect) / 2
  return { left: 0, top: side, right: 0, bottom: side }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'))
    reader.readAsDataURL(file)
  })
}

/** Tamaño de un SVG desde su viewBox o sus atributos width/height. */
export function parseSvgSize(svgText: string): { width: number; height: number } {
  const attr = (name: string): number | null => {
    const match = svgText.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, 'i'))
    if (!match) return null
    const value = Number.parseFloat(match[1]!)
    return Number.isFinite(value) && value > 0 ? value : null
  }

  const width = attr('width')
  const height = attr('height')
  if (width && height) return { width: Math.round(width), height: Math.round(height) }

  const viewBox = svgText.match(/viewBox\s*=\s*["']([^"']+)["']/i)
  if (viewBox) {
    const parts = viewBox[1]!.trim().split(/[\s,]+/).map(Number)
    const viewWidth = parts[2]
    const viewHeight = parts[3]
    if (viewWidth && viewHeight && viewWidth > 0 && viewHeight > 0) {
      return { width: Math.round(viewWidth), height: Math.round(viewHeight) }
    }
  }

  return { width: 512, height: 512 }
}

/** True si el WebP tiene chunks ANMF o el flag de animación en VP8X. */
async function esWebpAnimado(file: File): Promise<boolean> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (bytes.length < 21) return false
    const fourCc = (offset: number) =>
      String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!)
    if (fourCc(0) !== 'RIFF' || fourCc(8) !== 'WEBP') return false
    let offset = 12
    while (offset + 8 <= bytes.length) {
      const type = fourCc(offset)
      const size =
        (bytes[offset + 4]! |
          (bytes[offset + 5]! << 8) |
          (bytes[offset + 6]! << 16) |
          (bytes[offset + 7]! << 24)) >>>
        0
      if (type === 'ANMF') return true
      if (type === 'VP8X' && offset + 8 < bytes.length && (bytes[offset + 8]! & 0x02) !== 0) {
        return true
      }
      offset += 8 + size + (size % 2)
    }
    return false
  } catch {
    return false
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('La imagen no se pudo abrir'))
    image.src = src
  })
}

/**
 * Prepara una imagen para el editor: valida el tipo real, la achica si es muy
 * grande y la devuelve como data URL. Achicar al importar evita que un celular
 * se quede sin memoria (ver SECURITY.md).
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo no es una imagen')
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('La imagen pesa más de 20 MB')
  }

  // Los SVG quedan como vector: se guardan tal cual y se escalan al dibujarlos.
  if (file.type.includes('svg')) {
    let text = await file.text()
    const { width, height } = parseSvgSize(text)
    // Sin width/height algunos navegadores le dan tamaño 0 al dibujarlo: se
    // inyectan los del viewBox para que tenga tamaño intrínseco.
    if (!/width\s*=/i.test(text)) {
      text = text.replace(/<svg([^>]*)>/i, `<svg$1 width="${width}" height="${height}">`)
    }
    return {
      src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`,
      width,
      height,
    }
  }

  const dataUrl = await readAsDataUrl(file)
  const image = await loadImage(dataUrl)

  // GIF/WebP animados: no aplanar al redimensionar (se perdería el
  // movimiento). El WebP animado se marca con #genag-anim al final para
  // que el motor sepa que tiene que redibujar en bucle.
  const animado =
    file.type.includes('gif') ||
    (file.type.includes('webp') && (await esWebpAnimado(file)))
  if (animado) {
    return {
      src: file.type.includes('webp') ? `${dataUrl}#genag-anim` : dataUrl,
      width: image.naturalWidth,
      height: image.naturalHeight,
    }
  }

  const largest = Math.max(image.naturalWidth, image.naturalHeight)
  const needsResize = largest > MAX_DIMENSION

  if (!needsResize && dataUrl.length < 3_000_000) {
    return { src: dataUrl, width: image.naturalWidth, height: image.naturalHeight }
  }

  const scale = Math.min(1, MAX_DIMENSION / largest)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('El navegador no pudo procesar la imagen')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)

  const keepAlpha = !/jpe?g$/i.test(file.type)
  const src = keepAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85)

  return { src, width: canvas.width, height: canvas.height }
}
