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
