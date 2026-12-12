import qrcode from 'qrcode-generator'

export type QrImage = {
  src: string
  width: number
  height: number
}

/**
 * Genera un QR como PNG en el navegador (sin servicios externos). Sirve para
 * menús, promos y tarjetas: el cliente apunta la cámara y cae en el link.
 */
export function makeQrImage(
  text: string,
  options: { size?: number; margin?: number; dark?: string; light?: string } = {},
): QrImage {
  const targetSize = options.size ?? 512
  const margin = options.margin ?? 4
  const dark = options.dark ?? '#000000'
  const light = options.light ?? '#ffffff'

  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()

  const count = qr.getModuleCount()
  const cells = count + margin * 2
  // Tamaño entero por módulo: evita bordes borrosos al escalar.
  const scale = Math.max(1, Math.floor(targetSize / cells))
  const pixels = cells * scale

  const canvas = document.createElement('canvas')
  canvas.width = pixels
  canvas.height = pixels
  const ctx = canvas.getContext('2d')
  if (!ctx) return { src: '', width: pixels, height: pixels }

  ctx.fillStyle = light
  ctx.fillRect(0, 0, pixels, pixels)
  ctx.fillStyle = dark
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.isDark(row, col)) continue
      ctx.fillRect((col + margin) * scale, (row + margin) * scale, scale, scale)
    }
  }

  return { src: canvas.toDataURL('image/png'), width: pixels, height: pixels }
}
