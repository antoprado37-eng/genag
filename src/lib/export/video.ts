/**
 * Grabación de video en el navegador. No usa ningún servicio: el video se
 * arma con la misma pantalla que ve el usuario (MediaRecorder).
 */

/** Se prueba en orden: MP4 primero porque es lo que piden Instagram y TikTok. */
const VIDEO_MIME_TYPES = [
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
]

export type VideoSupport = { mimeType: string; extension: 'mp4' | 'webm' } | null

export function videoSupport(): VideoSupport {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    return null
  }
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null
  const mimeType = VIDEO_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type))
  if (!mimeType) return null
  return { mimeType, extension: mimeType.startsWith('video/mp4') ? 'mp4' : 'webm' }
}

export function pickVideoMimeType(): string | null {
  return videoSupport()?.mimeType ?? null
}

/**
 * Calidad del video. En equipos con pocos núcleos o poca memoria, armar un
 * video de 1080 se transforma en pocos cuadros por segundo (se ve entrecortado);
 * con el tamaño "liviano" sale fluido.
 */
export type VideoQuality = 'alta' | 'media' | 'liviana'

/** Lado máximo del video en píxeles, según la calidad. */
export const VIDEO_MAX_SIDE: Record<VideoQuality, number> = {
  alta: 1920,
  media: 1280,
  liviana: 960,
}

export const VIDEO_QUALITY_LABELS: Array<{ id: VideoQuality; label: string; hint: string }> = [
  { id: 'alta', label: 'Alta', hint: 'Más nítido, tarda más' },
  { id: 'media', label: 'Media', hint: 'Equilibrio' },
  { id: 'liviana', label: 'Liviana', hint: 'Para equipos lentos' },
]

export function defaultVideoQuality(): VideoQuality {
  if (typeof navigator === 'undefined') return 'media'
  const cores = navigator.hardwareConcurrency ?? 8
  // Memoria aproximada en GB; solo la informa Chrome, los demás usan 8.
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  if (cores <= 2 || memory <= 4) return 'liviana'
  if (cores <= 4) return 'media'
  return 'alta'
}

/** Descarga un archivo ya armado en memoria (el video recién grabado). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  // El navegador necesita el archivo unos instantes; después se libera.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function formatSeconds(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return minutes > 0 ? `${minutes}:${String(rest).padStart(2, '0')}` : `${rest} s`
}
