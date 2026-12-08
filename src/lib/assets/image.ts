export type PreparedImage = {
  src: string
  width: number
  height: number
}

const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_DIMENSION = 2048

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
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

  const dataUrl = await readAsDataUrl(file)
  const image = await loadImage(dataUrl)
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
