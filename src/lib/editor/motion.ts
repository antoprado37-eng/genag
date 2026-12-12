import type { NodeAnimation, SceneNode } from '../document/schema'

/** Animación de un elemento, sin los casos "sin animación". */
type NodeMotion = NonNullable<NodeAnimation>

/**
 * Animaciones de los elementos (estilo CapCut, pero calculadas acá).
 *
 * El documento solo guarda el preset, la espera y la duración. Este módulo
 * dice cómo está cada elemento en un instante dado; el lienzo lo aplica
 * para previsualizar y para grabar el video.
 */

/** Cómo está un elemento en un instante, respecto de su posición normal. */
export type MotionState = {
  /** 1 = opacidad normal del elemento. */
  opacity: number
  /** Desplazamiento como fracción del ancho/alto propio del elemento. */
  dx: number
  dy: number
  scale: number
  /** Grados extra de rotación. */
  angle: number
}

export const REST_MOTION: MotionState = { opacity: 1, dx: 0, dy: 0, scale: 1, angle: 0 }

export type MotionPreset = NodeMotion['preset']

export const MOTION_PRESETS: ReadonlyArray<{
  id: MotionPreset
  label: string
  /** Las animaciones en bucle se repiten durante todo el video. */
  loop: boolean
}> = [
  { id: 'fade', label: 'Aparecer', loop: false },
  { id: 'rise', label: 'Sube', loop: false },
  { id: 'drop', label: 'Baja', loop: false },
  { id: 'slide', label: 'De costado', loop: false },
  { id: 'pop', label: 'Pop', loop: false },
  { id: 'zoom', label: 'Zoom', loop: false },
  { id: 'pulse', label: 'Latido', loop: true },
  { id: 'float', label: 'Flotar', loop: true },
  { id: 'sway', label: 'Balanceo', loop: true },
]

export function isLoopPreset(preset: MotionPreset): boolean {
  return preset === 'pulse' || preset === 'float' || preset === 'sway'
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/** Arranca rápido y frena suave: es lo que se ve natural en textos. */
const easeOut = (progress: number): number => 1 - Math.pow(1 - progress, 3)

/** Pasa un poco el objetivo y vuelve: el "pop" clásico. */
const easeOutBack = (progress: number): number => {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(progress - 1, 3) + c1 * Math.pow(progress - 1, 2)
}

/** Segundos que tarda el último elemento en terminar de entrar. */
export function motionEndTime(nodes: SceneNode[]): number {
  let end = 0
  for (const node of nodes) {
    const animation = node.animation
    if (!node.visible || !animation) continue
    end = Math.max(
      end,
      animation.delay + (isLoopPreset(animation.preset) ? 0.6 : animation.duration),
    )
  }
  return end
}

/**
 * Estado del elemento en el segundo `time`. Sin animación (o después de que
 * terminó) devuelve el estado normal, así la imagen exportada sale completa.
 */
export function motionAt(animation: NodeMotion | undefined, time: number): MotionState {
  if (!animation) return REST_MOTION

  const local = Math.max(0, time - animation.delay)

  if (isLoopPreset(animation.preset)) {
    const wave = (period: number) => (1 - Math.cos((local / period) * Math.PI * 2)) / 2
    if (animation.preset === 'pulse') return { ...REST_MOTION, scale: 1 + 0.06 * wave(1.4) }
    if (animation.preset === 'float') return { ...REST_MOTION, dy: -0.03 * wave(3) }
    return { ...REST_MOTION, angle: 3 * Math.sin((local / 2.4) * Math.PI * 2) }
  }

  // Todavía no le tocó entrar: invisible pero ocupando su lugar.
  if (time < animation.delay) {
    return { ...REST_MOTION, opacity: 0, scale: animation.preset === 'pop' ? 0 : 1 }
  }

  const progress = clamp01(local / animation.duration)
  const eased = easeOut(progress)
  const remaining = 1 - eased

  switch (animation.preset) {
    case 'fade':
      return { ...REST_MOTION, opacity: eased }
    case 'rise':
      return { ...REST_MOTION, opacity: eased, dy: 0.18 * remaining }
    case 'drop':
      return { ...REST_MOTION, opacity: eased, dy: -0.18 * remaining }
    case 'slide':
      return { ...REST_MOTION, opacity: eased, dx: -0.35 * remaining }
    case 'pop':
      return { ...REST_MOTION, opacity: clamp01(progress * 4), scale: easeOutBack(progress) }
    case 'zoom':
      return { ...REST_MOTION, opacity: eased, scale: 1 + 0.35 * remaining }
    default:
      return REST_MOTION
  }
}
