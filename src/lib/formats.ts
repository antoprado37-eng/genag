export type PresetGroup = 'Redes' | 'Impresión' | 'Video' | 'Otros'

export type Preset = {
  id: string
  label: string
  hint: string
  width: number
  height: number
  group: PresetGroup
}

/** Tamaños en píxeles a 72 ppp. La exportación en alta resolución los multiplica. */
export const PRESETS: Preset[] = [
  {
    id: 'ig-post',
    label: 'Publicación de Instagram',
    hint: '1080 × 1080',
    width: 1080,
    height: 1080,
    group: 'Redes',
  },
  {
    id: 'ig-story',
    label: 'Historia / Reel',
    hint: '1080 × 1920',
    width: 1080,
    height: 1920,
    group: 'Redes',
  },
  {
    id: 'fb-post',
    label: 'Publicación de Facebook',
    hint: '1200 × 630',
    width: 1200,
    height: 630,
    group: 'Redes',
  },
  {
    id: 'yt-thumb',
    label: 'Miniatura de YouTube',
    hint: '1280 × 720',
    width: 1280,
    height: 720,
    group: 'Redes',
  },
  {
    id: 'flyer-a4',
    label: 'Flyer A4',
    hint: '2480 × 3508',
    width: 2480,
    height: 3508,
    group: 'Impresión',
  },
  {
    id: 'menu-a4',
    label: 'Menú A4',
    hint: '2480 × 3508',
    width: 2480,
    height: 3508,
    group: 'Impresión',
  },
  {
    id: 'invite',
    label: 'Invitación',
    hint: '1500 × 2100',
    width: 1500,
    height: 2100,
    group: 'Impresión',
  },
  {
    id: 'tarjeta',
    label: 'Tarjeta personal',
    hint: '1050 × 600',
    width: 1050,
    height: 600,
    group: 'Impresión',
  },
  {
    id: 'video-16-9',
    label: 'Video horizontal',
    hint: '1920 × 1080',
    width: 1920,
    height: 1080,
    group: 'Video',
  },
  {
    id: 'video-9-16',
    label: 'Video vertical',
    hint: '1080 × 1920',
    width: 1080,
    height: 1920,
    group: 'Video',
  },
]

/** Preset que se usa cuando no se eligió ninguno. */
export const DEFAULT_PRESET = PRESETS[0] as Preset

export function aspectRatio(preset: Preset): number {
  return preset.width / preset.height
}

/** Escala un preset para que entre en una caja, manteniendo proporción. */
export function fitInBox(
  preset: Preset,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  const scale = Math.min(maxWidth / preset.width, maxHeight / preset.height)
  return {
    width: Math.round(preset.width * scale),
    height: Math.round(preset.height * scale),
  }
}
