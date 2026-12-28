export type PinchPoint = { x: number; y: number }

export type PinchStart = {
  zoom: number
  x: number
  y: number
  distance: number
  center: PinchPoint
}

/** Calcula la vista para que el punto bajo los dedos permanezca anclado. */
export function calculatePinchView(
  start: PinchStart,
  distance: number,
  center: PinchPoint,
  minZoom: number,
  maxZoom: number,
): { zoom: number; x: number; y: number } {
  const safeStartDistance = Math.max(1, Number.isFinite(start.distance) ? start.distance : 1)
  const safeDistance = Math.max(1, Number.isFinite(distance) ? distance : 1)
  const zoom = Math.min(maxZoom, Math.max(
    minZoom,
    start.zoom * (safeDistance / safeStartDistance),
  ))
  const sceneX = (start.center.x - start.x) / start.zoom
  const sceneY = (start.center.y - start.y) / start.zoom
  return {
    zoom,
    x: center.x - sceneX * zoom,
    y: center.y - sceneY * zoom,
  }
}
