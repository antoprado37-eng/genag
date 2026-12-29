import type { NodeAnimation, NodeKeyframe, SceneNode } from '../document/schema'

/** Animación de un elemento, sin los casos "sin animación". */
type NodeMotion = NonNullable<NodeAnimation>

/**
 * Animaciones de los elementos (estilo CapCut, pero calculadas acá).
 *
 * El documento guarda el preset, la espera, la duración y la config
 * (intensidad, repeticiones, dirección, trayectoria). Este módulo dice
 * cómo está cada elemento en un instante dado; el lienzo lo aplica para
 * previsualizar y para grabar el video.
 */

/** Cómo está un elemento en un instante, respecto de su posición normal. */
export type MotionState = {
  /** 1 = opacidad normal del elemento. */
  opacity: number
  /** Desplazamiento como fracción del ancho/alto propio del elemento. */
  dx: number
  dy: number
  scale: number
  /** Escalas por eje (gelatina, volteo 3D). Si faltan, manda `scale`. */
  scaleX?: number
  scaleY?: number
  /** Grados extra de rotación. */
  angle: number
  /** Fracción de letras visibles (máquina de escribir). */
  textProgress?: number
  /** Brillo/resplandor extra 0..1 (animación de resplandor). */
  glow?: number
}

export const REST_MOTION: MotionState = { opacity: 1, dx: 0, dy: 0, scale: 1, angle: 0 }

export type MotionPreset = NodeMotion['preset']
export type MotionKind = 'entrada' | 'continuo' | 'salida'

export const MOTION_PRESETS: ReadonlyArray<{
  id: MotionPreset
  label: string
  kind: MotionKind
}> = [
  { id: 'fade', label: 'Aparecer', kind: 'entrada' },
  { id: 'rise', label: 'Sube', kind: 'entrada' },
  { id: 'drop', label: 'Baja', kind: 'entrada' },
  { id: 'slide', label: 'De costado', kind: 'entrada' },
  { id: 'pop', label: 'Pop', kind: 'entrada' },
  { id: 'zoom', label: 'Zoom', kind: 'entrada' },
  { id: 'bounce', label: 'Rebote', kind: 'entrada' },
  { id: 'spin', label: 'Giro 360°', kind: 'entrada' },
  { id: 'elastic', label: 'Elástico', kind: 'entrada' },
  { id: 'jelly', label: 'Gelatina', kind: 'entrada' },
  { id: 'flip3d', label: 'Volteo 3D', kind: 'entrada' },
  { id: 'typewriter', label: 'Máquina de escribir', kind: 'entrada' },
  { id: 'path', label: 'Trayectoria', kind: 'entrada' },
  { id: 'pulse', label: 'Latido', kind: 'continuo' },
  { id: 'float', label: 'Flotar', kind: 'continuo' },
  { id: 'sway', label: 'Balanceo', kind: 'continuo' },
  { id: 'shake', label: 'Vibración', kind: 'continuo' },
  { id: 'tremble', label: 'Temblor', kind: 'continuo' },
  { id: 'glow', label: 'Resplandor', kind: 'continuo' },
  { id: 'fadeOut', label: 'Desvanece', kind: 'salida' },
  { id: 'slideOut', label: 'Sale de costado', kind: 'salida' },
  { id: 'zoomOut', label: 'Se aleja', kind: 'salida' },
]

const LOOP_PRESETS: ReadonlySet<MotionPreset> = new Set([
  'pulse',
  'float',
  'sway',
  'shake',
  'tremble',
  'glow',
])

const EXIT_PRESETS: ReadonlySet<MotionPreset> = new Set(['fadeOut', 'slideOut', 'zoomOut'])

export function isLoopPreset(preset: MotionPreset): boolean {
  return LOOP_PRESETS.has(preset)
}

export function isExitPreset(preset: MotionPreset): boolean {
  return EXIT_PRESETS.has(preset)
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

/** Rebote elástico que se pasa y oscila hasta calmarse. */
const easeOutElastic = (progress: number): number => {
  if (progress <= 0) return 0
  if (progress >= 1) return 1
  const c4 = (2 * Math.PI) / 3
  return Math.pow(2, -10 * progress) * Math.sin((progress * 10 - 0.75) * c4) + 1
}

/** Trayectoria por defecto (arco suave) si el elemento no trae la suya. */
const DEFAULT_PATH: Array<{ x: number; y: number }> = [
  { x: -0.6, y: 0.25 },
  { x: -0.2, y: -0.3 },
  { x: 0.35, y: 0.1 },
  { x: 0, y: 0 },
]

/** Punto sobre una trayectoria (fracciones del tamaño propio) en `p` 0..1. */
function pathPoint(
  points: Array<{ x: number; y: number }>,
  progress: number,
): { dx: number; dy: number } {
  if (points.length === 0) return { dx: 0, dy: 0 }
  if (points.length === 1) return { dx: points[0]!.x, dy: points[0]!.y }
  const segments: number[] = []
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const len = Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y)
    segments.push(len)
    total += len
  }
  let target = progress * total
  for (let i = 1; i < points.length; i++) {
    const len = segments[i - 1]!
    if (target <= len || i === points.length - 1) {
      const t = len > 0 ? Math.min(1, target / len) : 0
      return {
        dx: points[i - 1]!.x + (points[i]!.x - points[i - 1]!.x) * t,
        dy: points[i - 1]!.y + (points[i]!.y - points[i - 1]!.y) * t,
      }
    }
    target -= len
  }
  const last = points[points.length - 1]!
  return { dx: last.x, dy: last.y }
}

/** Segundos que tarda el último elemento en terminar de entrar. */
export function motionEndTime(nodes: SceneNode[]): number {
  let end = 0
  for (const node of nodes) {
    const animation = node.animation
    if (!node.visible || !animation) continue
    end = Math.max(
      end,
      animation.delay +
        (isLoopPreset(animation.preset)
          ? 0.6
          : animation.duration * (animation.repeat ?? 1)),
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

  const intensity = animation.intensity ?? 1
  const local = Math.max(0, time - animation.delay)

  if (isLoopPreset(animation.preset)) {
    const wave = (period: number) => (1 - Math.cos((local / period) * Math.PI * 2)) / 2
    switch (animation.preset) {
      case 'pulse':
        return { ...REST_MOTION, scale: 1 + 0.06 * intensity * wave(1.4) }
      case 'float':
        return { ...REST_MOTION, dy: -0.03 * intensity * wave(3) }
      case 'sway':
        return { ...REST_MOTION, angle: 3 * intensity * Math.sin((local / 2.4) * Math.PI * 2) }
      case 'shake':
        return {
          ...REST_MOTION,
          dx: 0.018 * intensity * Math.sin(local * 34),
          dy: 0.012 * intensity * Math.sin(local * 27 + 1.3),
        }
      case 'tremble':
        return {
          ...REST_MOTION,
          angle: 1.4 * intensity * Math.sin(local * 46),
          dx: 0.008 * intensity * Math.sin(local * 52),
        }
      case 'glow':
        return { ...REST_MOTION, glow: wave(2) * Math.min(1.5, intensity) }
      default:
        return REST_MOTION
    }
  }

  // Salidas: visible hasta que le toca salir; después desaparece.
  if (isExitPreset(animation.preset)) {
    if (time < animation.delay) return REST_MOTION
    const progress = clamp01(local / animation.duration)
    const eased = easeOut(progress)
    const remaining = 1 - eased
    switch (animation.preset) {
      case 'fadeOut':
        return { ...REST_MOTION, opacity: remaining }
      case 'slideOut': {
        const dir = animation.direction ?? 'left'
        const amount = 0.45 * intensity * eased
        return {
          ...REST_MOTION,
          opacity: clamp01(1 - progress * 1.4),
          dx: dir === 'right' ? amount : dir === 'up' || dir === 'down' ? 0 : -amount,
          dy: dir === 'down' ? amount : dir === 'up' ? -amount : 0,
        }
      }
      case 'zoomOut':
        return { ...REST_MOTION, opacity: remaining, scale: Math.max(0.05, 1 - 0.4 * intensity * eased) }
      default:
        return REST_MOTION
    }
  }

  // Todavía no le tocó entrar: invisible pero ocupando su lugar.
  if (time < animation.delay) {
    return {
      ...REST_MOTION,
      opacity: 0,
      scale: animation.preset === 'pop' ? 0 : 1,
      scaleX: animation.preset === 'flip3d' ? 0.12 : undefined,
      textProgress: animation.preset === 'typewriter' ? 0 : undefined,
    }
  }

  const repeat = Math.max(1, animation.repeat ?? 1)
  const cycle = Math.min(local, animation.duration * repeat)
  const progress = clamp01((cycle % animation.duration) / animation.duration || (cycle > 0 && cycle % animation.duration === 0 ? 1 : 0))
  const eased = easeOut(progress)
  const remaining = 1 - eased

  switch (animation.preset) {
    case 'fade':
      return { ...REST_MOTION, opacity: eased }
    case 'rise':
      return { ...REST_MOTION, opacity: eased, dy: 0.18 * intensity * remaining }
    case 'drop':
      return { ...REST_MOTION, opacity: eased, dy: -0.18 * intensity * remaining }
    case 'slide': {
      const dir = animation.direction ?? 'left'
      const amount = 0.35 * intensity * remaining
      return {
        ...REST_MOTION,
        opacity: eased,
        dx: dir === 'right' ? amount : dir === 'up' || dir === 'down' ? 0 : -amount,
        dy: dir === 'down' ? amount : dir === 'up' ? -amount : 0,
      }
    }
    case 'pop':
      return {
        ...REST_MOTION,
        opacity: clamp01(progress * 4),
        scale: 1 + (easeOutBack(progress) - 1) * intensity,
      }
    case 'zoom':
      return { ...REST_MOTION, opacity: eased, scale: 1 + 0.35 * intensity * remaining }
    case 'bounce': {
      const bounce = Math.abs(Math.sin(progress * Math.PI * 3)) * (1 - progress)
      return {
        ...REST_MOTION,
        opacity: clamp01(progress * 5),
        dy: -0.4 * intensity * bounce + 0.12 * intensity * remaining,
      }
    }
    case 'spin':
      return {
        ...REST_MOTION,
        opacity: clamp01(progress * 3),
        angle: 360 * intensity * eased,
        scale: 0.6 + 0.4 * eased,
      }
    case 'elastic': {
      const scale = 1 + (easeOutElastic(progress) - 1) * intensity
      return { ...REST_MOTION, opacity: clamp01(progress * 4), scale: Math.max(0.05, scale) }
    }
    case 'jelly': {
      const wobble = Math.sin(progress * Math.PI * 6) * (1 - progress)
      return {
        ...REST_MOTION,
        opacity: clamp01(progress * 4),
        scale: 1,
        scaleX: 1 + 0.28 * intensity * wobble,
        scaleY: 1 - 0.2 * intensity * wobble,
      }
    }
    case 'flip3d':
      return {
        ...REST_MOTION,
        opacity: clamp01(progress * 3),
        scale: 1,
        // Nunca llega a 0: un ancho invisible se siente como "texto borrado".
        scaleX: Math.max(0.12, Math.abs(Math.cos((1 - eased) * (Math.PI / 2)))),
        scaleY: 1,
      }
    case 'typewriter':
      return { ...REST_MOTION, textProgress: progress }
    case 'path': {
      const points = animation.path && animation.path.length > 1 ? animation.path : DEFAULT_PATH
      const at = pathPoint(points, eased)
      return {
        ...REST_MOTION,
        opacity: clamp01(Math.min(progress * 4, (1 - progress) * 4) + 0.25),
        dx: at.dx * intensity,
        dy: at.dy * intensity,
      }
    }
    default:
      return REST_MOTION
  }
}


/** Interpola posición, tamaño, giro y opacidad entre fotogramas clave. */
export function keyframeAt(keyframes: NodeKeyframe[] | undefined, time: number): Omit<NodeKeyframe, 'time'> | null {
  if (!keyframes?.length) return null
  const frames = [...keyframes].sort((a, b) => a.time - b.time)
  const first = frames[0]!
  const last = frames[frames.length - 1]!
  if (time <= first.time) return { x:first.x, y:first.y, width:first.width, height:first.height, rotation:first.rotation, opacity:first.opacity }
  if (time >= last.time) return { x:last.x, y:last.y, width:last.width, height:last.height, rotation:last.rotation, opacity:last.opacity }
  const index = frames.findIndex(frame => frame.time >= time)
  const from = frames[index - 1]!
  const to = frames[index]!
  const p = (time - from.time) / Math.max(0.0001, to.time - from.time)
  const lerp = (a:number,b:number) => a + (b-a)*p
  return { x:lerp(from.x,to.x), y:lerp(from.y,to.y), width:lerp(from.width,to.width), height:lerp(from.height,to.height), rotation:lerp(from.rotation,to.rotation), opacity:lerp(from.opacity,to.opacity) }
}
