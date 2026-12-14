/**
 * Quita el fondo de una foto/silueta con IA, 100% en el navegador.
 * El modelo (isnet fp16) se descarga una sola vez desde el CDN de la
 * librería y queda en caché del navegador. Es más grande que el
 * cuantizado pero recorta mucho mejor los bordes en fotos reales.
 */
export async function removeImageBackground(
  source: Blob,
  onProgress?: (label: string, percent: number | null) => void,
): Promise<File> {
  const { removeBackground } = await import('@imgly/background-removal')
  const blob = await removeBackground(source, {
    model: 'isnet_fp16',
    output: { format: 'image/png', quality: 1 },
    progress: (key, current, total) => {
      onProgress?.(key, total > 0 ? Math.round((current / total) * 100) : null)
    },
  })
  return cleanCutoutEdges(new File([blob], 'sin-fondo.png', { type: 'image/png' }))
}

/**
 * Limpia el recorte en tres pasos:
 * 1. Endurece el alfa (lo casi transparente a 0, lo casi opaco a 255):
 *    saca el borde lavado/semiborroso que deja la máscara suave.
 * 2. Rellena los huecos interiores: todo píxel transparente que no se
 *    conecta con el borde de la imagen era sujeto comido por el modelo;
 *    se rellena con el color del píxel sólido más cercano (el RGB de la
 *    máscara en lo transparente suele ser basura). Arregla personajes/
 *    fotos con partes claras u oscuras que el modelo confunde con el fondo.
 * 3. Erosiona el alfa 1 píxel para comerse el halo residual del borde.
 */
async function cleanCutoutEdges(source: File): Promise<File> {
  const url = URL.createObjectURL(source)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const width = image.naturalWidth
    const height = image.naturalHeight
    if (!width || !height || width * height > 12_000_000) return source
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return source
    context.drawImage(image, 0, 0)
    const data = context.getImageData(0, 0, width, height)
    const pixels = data.data
    const total = width * height
    const alpha = new Uint8ClampedArray(total)
    for (let i = 0; i < total; i++) {
      const value = pixels[i * 4 + 3] ?? 0
      alpha[i] = value <= 40 ? 0 : value >= 215 ? 255 : Math.round(((value - 40) / 175) * 255)
    }
    // Relleno de huecos: inundar desde los bordes por lo transparente.
    const seen = new Uint8Array(total)
    const stack: number[] = []
    const seed = (index: number) => {
      if (!seen[index] && (alpha[index] ?? 255) < 80) {
        seen[index] = 1
        stack.push(index)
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
    while (stack.length > 0) {
      const index = stack.pop()!
      const x = index % width
      const y = Math.floor(index / width)
      if (x > 0) seed(index - 1)
      if (x < width - 1) seed(index + 1)
      if (y > 0) seed(index - width)
      if (y < height - 1) seed(index + width)
    }
    // Relleno de huecos tomando el color del sólido más cercano: el RGB
    // que trae la máscara en las zonas transparentes suele ser basura
    // (negro), y dejarlo se ve como manchas de otro color adentro.
    const isHole = new Uint8Array(total)
    for (let i = 0; i < total; i++) {
      if (!seen[i] && (alpha[i] ?? 255) < 80) isHole[i] = 1
    }
    const filled = new Uint8Array(total)
    for (let i = 0; i < total; i++) {
      if (!isHole[i] && (alpha[i] ?? 0) >= 80) filled[i] = 1
    }
    const queue: number[] = []
    const tryFillFrom = (target: number, sourceIndex: number) => {
      if (!isHole[target] || filled[target]) return
      pixels[target * 4] = pixels[sourceIndex * 4] ?? 0
      pixels[target * 4 + 1] = pixels[sourceIndex * 4 + 1] ?? 0
      pixels[target * 4 + 2] = pixels[sourceIndex * 4 + 2] ?? 0
      filled[target] = 1
      alpha[target] = 255
      queue.push(target)
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = y * width + x
        if (!isHole[index] || filled[index]) continue
        if (x > 0 && filled[index - 1]) tryFillFrom(index, index - 1)
        else if (x < width - 1 && filled[index + 1]) tryFillFrom(index, index + 1)
        else if (y > 0 && filled[index - width]) tryFillFrom(index, index - width)
        else if (y < height - 1 && filled[index + width]) tryFillFrom(index, index + width)
      }
    }
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head]!
      const x = index % width
      const y = Math.floor(index / width)
      if (x > 0) tryFillFrom(index - 1, index)
      if (x < width - 1) tryFillFrom(index + 1, index)
      if (y > 0) tryFillFrom(index - width, index)
      if (y < height - 1) tryFillFrom(index + width, index)
    }
    for (let i = 0; i < total; i++) {
      if (isHole[i] && !filled[i]) alpha[i] = 255
    }
    // Erosión 1px del borde (mínimo del entorno 3×3).
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = y * width + x
        let min = alpha[index] ?? 0
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx
            const ny = y + dy
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
              min = 0
            } else {
              const neighbor = alpha[ny * width + nx] ?? 0
              if (neighbor < min) min = neighbor
            }
          }
        }
        pixels[index * 4 + 3] = min < 8 ? 0 : min
      }
    }
    context.putImageData(data, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) return source
    return new File([blob], 'sin-fondo.png', { type: 'image/png' })
  } catch {
    return source
  } finally {
    URL.revokeObjectURL(url)
  }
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
