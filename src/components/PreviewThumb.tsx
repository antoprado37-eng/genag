import type { Preview } from '../lib/preview'

/** Recorte CSS de estrella de 5 puntas, en porcentajes del elemento. */
function starClipPath(): string {
  const raw: Array<{ x: number; y: number }> = []
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? 1 : 0.45
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    raw.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius })
  }
  const minX = Math.min(...raw.map((point) => point.x))
  const maxX = Math.max(...raw.map((point) => point.x))
  const minY = Math.min(...raw.map((point) => point.y))
  const maxY = Math.max(...raw.map((point) => point.y))
  const points = raw
    .map((point) => `${(((point.x - minX) / (maxX - minX)) * 100).toFixed(1)}% ${(((point.y - minY) / (maxY - minY)) * 100).toFixed(1)}%`)
    .join(', ')
  return `polygon(${points})`
}

/** Miniatura liviana de una página: fondo, formas y texto, sin cargar fotos. */
export function PreviewThumb({
  preview,
  maxWidth,
  maxHeight,
}: {
  preview: Preview
  maxWidth: number
  maxHeight: number
}) {
  const scale = Math.min(maxWidth / preview.width, maxHeight / preview.height)
  const width = Math.max(12, preview.width * scale)
  const height = Math.max(12, preview.height * scale)

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-[3px] shadow-[0_6px_20px_-6px_rgba(0,0,0,0.8)] ring-1 ring-white/10"
      style={{
        width,
        height,
        background: preview.gradient
          ? `linear-gradient(${preview.gradient.angle}deg, ${preview.gradient.from}, ${preview.gradient.to})`
          : preview.background,
      }}
      aria-hidden
    >
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <clipPath id="estudio-corazon" clipPathUnits="objectBoundingBox">
            <path d="M0.5 0.9 C0.2 0.65 0.05 0.45 0.05 0.28 C0.05 0.14 0.16 0.06 0.27 0.06 C0.38 0.06 0.47 0.13 0.5 0.22 C0.53 0.13 0.62 0.06 0.73 0.06 C0.84 0.06 0.95 0.14 0.95 0.28 C0.95 0.45 0.8 0.65 0.5 0.9 Z" />
          </clipPath>
        </defs>
      </svg>
      {preview.nodes.map((node, index) => {
        const style = {
          left: node.x * scale,
          top: node.y * scale,
          width: node.width * scale,
          height: node.height * scale,
          opacity: node.opacity,
          transform: node.rotation ? `rotate(${node.rotation}deg)` : undefined,
          background:
            node.type === 'image'
              ? 'rgba(148, 163, 184, 0.35)'
              : node.type === 'text'
                ? undefined
                : node.fill,
          borderRadius:
            node.type === 'ellipse'
              ? '50%'
              : node.type === 'rect'
                ? Math.max(0, (node.radius ?? 0) * scale)
                : undefined,
          color: node.fill,
          clipPath:
            node.type === 'image' && node.frameShape === 'star'
              ? starClipPath()
              : node.type === 'image' && node.frameShape === 'triangle'
                ? 'polygon(50% 0%, 100% 100%, 0% 100%)'
                : node.type === 'image' && node.frameShape === 'heart'
                  ? 'url(#estudio-corazon)'
                  : node.type === 'image' && node.frameShape === 'circle'
                    ? 'ellipse(50% 50% at 50% 50%)'
                    : node.type === 'star'
                      ? starClipPath()
                      : node.type === 'triangle'
                        ? 'polygon(50% 0%, 100% 100%, 0% 100%)'
                        : node.type === 'heart'
                          ? 'url(#estudio-corazon)'
                          : node.type === 'diamond'
                            ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'
                            : undefined,
          fontSize: node.fontSize ? Math.max(1, node.fontSize * scale) : undefined,
          lineHeight: 1.05,
        }
        return (
          <div
            key={index}
            className="absolute overflow-hidden whitespace-pre"
            style={style}
          >
            {node.type === 'text' ? node.text : null}
          </div>
        )
      })}
    </div>
  )
}
