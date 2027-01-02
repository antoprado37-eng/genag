/**
 * Quita el fondo de una foto/silueta.
 *
 * Dos caminos, sin claves en el navegador:
 * 1) Rápido (celular): la foto se achica a 768 px antes de segmentar.
 *    En un teléfono eso baja el tiempo de minutos a segundos y usa
 *    mucho menos memoria. La máscara se dibuja igual sobre el original.
 * 2) Completo: el modelo isnet se descarga una sola vez y queda en
 *    caché del navegador; las siguientes veces no vuelve a bajar.
 *
 * La IA se usa solo para obtener la máscara de recorte; el color
 * siempre es el de la foto original. Usar el RGB que devuelve el modelo
 * dejaba manchas negras/basura donde la máscara fallaba adentro del
 * sujeto. Con la máscara sobre el original:
 * - los huecos interiores se rellenan con el píxel real de la foto;
 * - ningún detalle interior cambia de color.
 */
const SEGMENT_MAX_DIMENSION = 768

let segmentModulePromise: Promise<typeof import('@imgly/background-removal')> | null = null

function loadSegmentModule() {
  segmentModulePromise ??= import('@imgly/background-removal')
  return segmentModulePromise
}

/** Achica la foto para segmentar rápido (en el celu). Devuelve el blob a segmentar. */
async function shrinkForSegment(source: Blob): Promise<Blob> {
  const url = URL.createObjectURL(source)
  try {
    const image = await loadImage(url)
    const largest = Math.max(image.naturalWidth, image.naturalHeight)
    if (largest <= SEGMENT_MAX_DIMENSION) return source
    const scale = SEGMENT_MAX_DIMENSION / largest
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) return source
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    return blob ?? source
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function removeImageBackground(
  source: Blob,
  onProgress?: (label: string, percent: number | null) => void,
): Promise<File> {
  const { segmentForeground } = await loadSegmentModule()
  const small = await shrinkForSegment(source)
  const mask = await segmentForeground(small, {
    model: 'isnet_fp16',
    progress: (key, current, total) => {
      onProgress?.(key, total > 0 ? Math.round((current / total) * 100) : null)
    },
  })
  return applyMaskToOriginal(source, mask)
}

/**
 * Aplica la máscara (blanco = sujeto) sobre la foto original:
 * endurece un poco el alfa, rellena huecos interiores conservando el
 * color real y erosiona 1 píxel el filo para sacar el tinte del fondo.
 */
async function applyMaskToOriginal(source: Blob, mask: Blob): Promise<File> {
  const sourceUrl = URL.createObjectURL(source)
  const maskUrl = URL.createObjectURL(mask)
  try {
    const [image, maskImage] = await Promise.all([
      loadImage(sourceUrl),
      loadImage(maskUrl),
    ])
    const width = image.naturalWidth
    const height = image.naturalHeight
    if (!width || !height) throw new Error('No se pudo leer la imagen')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('El navegador no pudo procesar la imagen')
    context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, width, height)
    const pixels = data.data
    const total = width * height

    // Alfa desde la máscara (blanco = sujeto), llevada al tamaño original.
    const maskCanvas = document.createElement('canvas')
    maskCanvas.width = width
    maskCanvas.height = height
    const maskContext = maskCanvas.getContext('2d')
    if (!maskContext) throw new Error('El navegador no pudo procesar la imagen')
    maskContext.drawImage(maskImage, 0, 0, width, height)
    const maskData = maskContext.getImageData(0, 0, width, height).data
    const alpha = new Uint8ClampedArray(total)
    for (let i = 0; i < total; i++) {
      const value = maskData[i * 4] ?? 0
      alpha[i] = refineMaskValue(value)
    }

    // Huecos interiores: inundar desde el borde por lo transparente; lo
    // no alcanzado vuelve a opaco (el color ya es el de la foto).
    fillInteriorHoles(alpha, width, height)

    // Mantener el alfa suave de cabello, telas y bordes semitransparentes.
    // Solo se descarta el ruido casi invisible; no se encoge toda la silueta.
    for (let i = 0; i < total; i++) {
      const originalAlpha = pixels[i * 4 + 3] ?? 255
      pixels[i * 4 + 3] = Math.min(alpha[i] ?? 0, originalAlpha)
    }
    context.putImageData(data, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('El navegador no pudo generar la imagen')
    return new File([blob], 'sin-fondo.png', { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(sourceUrl)
    URL.revokeObjectURL(maskUrl)
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('No se pudo abrir la imagen'))
    image.src = src
  })
}

/** Pone en 255 el alfa transparente que no se conecta con el borde. */
export function fillInteriorHoles(alpha: Uint8ClampedArray, width: number, height: number) {
  const total = width * height
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || total > alpha.length) {
    throw new Error('Dimensiones inválidas para la máscara')
  }

  // Una cola tipada evita el enorme overhead de un Array<number> en fotos grandes.
  // Cada píxel entra como máximo una vez, así que total posiciones alcanzan.
  const seen = new Uint8Array(total)
  const queue = new Uint32Array(total)
  let head = 0
  let tail = 0
  const seed = (index: number) => {
    if (!seen[index] && (alpha[index] ?? 255) < 80) {
      seen[index] = 1
      queue[tail++] = index
    }
  }
  for (let x = 0; x < width; x++) {
    seed(x)
    seed((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    seed(y * width)
    seed(y * width + width - 1)
  }
  while (head < tail) {
    const index = queue[head++]!
    const x = index % width
    if (x > 0) seed(index - 1)
    if (x < width - 1) seed(index + 1)
    if (index >= width) seed(index - width)
    if (index < total - width) seed(index + width)
  }
  for (let i = 0; i < total; i++) {
    if (!seen[i] && (alpha[i] ?? 255) < 80) alpha[i] = 255
  }
}

/**
 * Suaviza la máscara sin cortar los bordes semitransparentes.
 * Conserva mejor cabello, pelaje, velo y detalles finos que un umbral duro.
 */
export function refineMaskValue(value: number): number {
  const t = Math.max(0, Math.min(1, (value - 10) / 235))
  return Math.round(t * t * (3 - 2 * t) * 255)
}

/**
 * Saca el color de una imagen (blanco y negro) conservando la transparencia.
 * Para siluetas: primero se quita el fondo y después se aplica esto.
 */
export async function toGrayscaleImage(source: Blob): Promise<File> {
  const url = URL.createObjectURL(source)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('El navegador no pudo procesar la imagen')
    context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, canvas.width, canvas.height)
    const pixels = data.data
    for (let i = 0; i < pixels.length; i += 4) {
      const gray = Math.round(
        (pixels[i] ?? 0) * 0.2126 + (pixels[i + 1] ?? 0) * 0.7152 + (pixels[i + 2] ?? 0) * 0.0722,
      )
      pixels[i] = gray
      pixels[i + 1] = gray
      pixels[i + 2] = gray
    }
    context.putImageData(data, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('El navegador no pudo generar la imagen')
    return new File([blob], 'sin-fondo-ni-color.png', { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(url)
  }
}
