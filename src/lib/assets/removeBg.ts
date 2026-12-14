/**
 * Quita el fondo de una foto/silueta con IA, 100% en el navegador.
 * El modelo (isnet cuantizado, el más liviano) se descarga una sola vez
 * desde el CDN de la librería y queda en caché del navegador.
 */
export async function removeImageBackground(
  source: Blob,
  onProgress?: (label: string, percent: number | null) => void,
): Promise<File> {
  const { removeBackground } = await import('@imgly/background-removal')
  const blob = await removeBackground(source, {
    model: 'isnet_quint8',
    output: { format: 'image/png', quality: 1 },
    progress: (key, current, total) => {
      onProgress?.(key, total > 0 ? Math.round((current / total) * 100) : null)
    },
  })
  return new File([blob], 'sin-fondo.png', { type: 'image/png' })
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
