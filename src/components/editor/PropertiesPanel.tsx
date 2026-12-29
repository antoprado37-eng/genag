import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Bold,
  Contrast,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Italic,
  ImagePlus,
  Lock,
  PaintBucket,
  Paintbrush,
  Scissors,
  Strikethrough,
  Trash2,
  Underline,
  Ungroup,
} from 'lucide-react'
import { createId } from '../../lib/document/factory'
import { PRESETS } from '../../lib/formats'
import { coverCropFor, prepareImage } from '../../lib/assets/image'
import { removeImageBackground, toGrayscaleImage } from '../../lib/assets/removeBg'
import type { NodeAnimation, NodePatch, PageGradient, SceneNode, TextShadow } from '../../lib/document/schema'
import { useEditorStore, useSelectedNode, type AlignEdge } from '../../lib/editor/store'
import {
  deleteSnapshot,
  listSnapshots,
  loadSnapshot,
  saveAsset,
  saveCustomTemplate,
  saveSnapshot,
  type SnapshotSummary,
} from '../../lib/storage/local'
import { TEMPLATE_CATEGORIES } from '../../lib/templates'
import { isLoopPreset, MOTION_PRESETS, type MotionPreset } from '../../lib/editor/motion'
import { ChipButton, ColorField, IconButton, NumberField, SectionTitle, SliderField } from './ui'
import FontPicker from './FontPicker'

const MOTION_DURATION = 0.6

/** Pestañas del panel: deslizan hasta la sección correspondiente. */
const PANEL_TABS: Array<{ label: string; targets: string[] }> = [
  { label: 'Posición', targets: ['Posición y tamaño'] },
  { label: 'Texto', targets: ['Texto'] },
  { label: 'Estilo', targets: ['Forma de la imagen', 'Color del adorno', 'Borde', 'Fondo del texto', 'Contorno'] },
  { label: 'Efectos', targets: ['Ajustes de imagen', 'Sombra', 'Animación', 'Contorno'] },
]

export default function PropertiesPanel({ onPreview }: { onPreview?: () => void }) {
  const node = useSelectedNode()
  const page = useEditorStore((state) => state.doc.pages[state.activePageIndex] ?? state.doc.pages[0])
  const patchSelection = useEditorStore((state) => state.patchSelection)
  const deleteSelection = useEditorStore((state) => state.deleteSelection)
  const duplicateSelection = useEditorStore((state) => state.duplicateSelection)
  const moveSelection = useEditorStore((state) => state.moveSelection)
  const run = useEditorStore((state) => state.run)
  const selection = useEditorStore((state) => state.selection)
  const copyStyle = useEditorStore((state) => state.copyStyle)
  const ungroupSelection = useEditorStore((state) => state.ungroupSelection)
  const applyStyle = useEditorStore((state) => state.applyStyle)
  const styleClipboard = useEditorStore((state) => state.styleClipboard)
  const [activeTab, setActiveTab] = useState('Posición')
  const fillImageRef = useRef<HTMLInputElement | null>(null)

  if (!node || !page) {
    if (selection.length > 1) return <MultiPanel count={selection.length} onPreview={onPreview} />
    return <PagePanel onPreview={onPreview} />
  }

  const patch = patchSelection

  return (
    <div className="space-y-5">
      <div className="sticky -top-4 z-10 -mx-4 flex gap-1.5 overflow-x-auto border-b border-line bg-white px-4 py-2">
        {PANEL_TABS.filter((tab) => tab.label !== 'Texto' || node.type === 'text').map((tab) => (
          <button
            key={tab.label}
            type="button"
            aria-pressed={activeTab === tab.label}
            onClick={() => {
              setActiveTab(tab.label)
              for (const target of tab.targets) {
                const heading = [...document.querySelectorAll('h2')].find(
                  (h) => (h.textContent || '').trim() === target && h.getClientRects().length > 0,
                )
                if (heading) {
                  heading.scrollIntoView({ behavior: 'auto', block: 'start' })
                  break
                }
              }
            }}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
              activeTab === tab.label
                ? 'bg-gradient-to-r from-accent to-accent-2 text-white shadow-lg shadow-accent/25'
                : 'bg-violet-50 text-violet-800 hover:bg-violet-50 hover:text-violet-950'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <section>
        <SectionTitle>Posición y tamaño</SectionTitle>
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="X" value={node.x} onChange={(x) => patch({ x })} />
            <NumberField label="Y" value={node.y} onChange={(y) => patch({ y })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="Ancho"
              value={node.width}
              min={1}
              max={page.width * 4}
              onChange={(width) => patch({ width })}
            />
            <NumberField
              label="Alto"
              value={node.height}
              min={1}
              max={page.height * 4}
              onChange={(height) => patch({ height })}
            />
          </div>
        </div>
        <p className="mt-1 text-[10px] text-[#9b8ab0]">
          {node.type === 'image'
            ? 'Arrastrá una esquina del lienzo para agrandar sin deformar.'
            : 'Píxeles de la página.'}
        </p>
      </section>

      <button
        type="button"
        onClick={deleteSelection}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 text-sm font-medium text-rose-300 transition hover:border-rose-400/40 hover:bg-rose-500/15"
      >
        <Trash2 size={16} /> Borrar elemento
      </button>

      <section>
        <SectionTitle>Orden</SectionTitle>
        <div className="grid grid-cols-4 gap-1.5">
          <ChipButton onClick={() => moveSelection('front')}>Al frente</ChipButton>
          <ChipButton onClick={() => moveSelection('forward')}>Subir</ChipButton>
          <ChipButton onClick={() => moveSelection('backward')}>Bajar</ChipButton>
          <ChipButton onClick={() => moveSelection('back')}>Al fondo</ChipButton>
        </div>
      </section>

      <section>
        <SectionTitle>Posición</SectionTitle>
        <div className="grid grid-cols-2 gap-1.5">
          <ChipButton
            active={node.flipX === true}
            onClick={() => patch({ flipX: node.flipX !== true })}
          >
            <span className="flex items-center justify-center gap-1.5">
              <FlipHorizontal2 size={14} /> Horizontal
            </span>
          </ChipButton>
          <ChipButton
            active={node.flipY === true}
            onClick={() => patch({ flipY: node.flipY !== true })}
          >
            <span className="flex items-center justify-center gap-1.5">
              <FlipVertical2 size={14} /> Vertical
            </span>
          </ChipButton>
        </div>
        <p className="mt-1 text-[10px] text-[#9b8ab0]">
          Espeja la imagen: que mire para el otro lado (izquierda a derecha o
          arriba a abajo).
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <label htmlFor="blend-mode" className="text-xs text-violet-800">
            Modo de fusión
          </label>
          <select
            id="blend-mode"
            aria-label="Modo de fusión"
            value={node.blendMode ?? 'normal'}
            onChange={(event) => patch({ blendMode: event.target.value })}
            className="h-8 rounded-lg border border-line bg-surface-2 px-2 text-xs text-violet-950 focus:border-accent focus:outline-none"
          >
            <option value="normal">Normal</option>
            <option value="multiply">Multiplicar</option>
            <option value="screen">Aclarar</option>
            <option value="overlay">Superponer</option>
            <option value="darken">Oscurecer</option>
            <option value="lighten">Iluminar</option>
            <option value="color-dodge">Esquivar color</option>
            <option value="color-burn">Quemar color</option>
            <option value="hard-light">Luz dura</option>
            <option value="soft-light">Luz suave</option>
            <option value="difference">Diferencia</option>
            <option value="exclusion">Exclusión</option>
            <option value="hue">Tono</option>
            <option value="saturation">Saturación</option>
            <option value="color">Color</option>
            <option value="luminosity">Luminosidad</option>
          </select>
        </div>
      </section>

      <section className="space-y-3">
        <SliderField
          label="Rotación"
          value={Math.round(node.rotation)}
          min={-180}
          max={180}
          step={1}
          format={(value) => `${value}°`}
          onChange={(rotation) => patch({ rotation })}
        />
        <SliderField
          label="Opacidad"
          value={node.opacity}
          min={0.05}
          max={1}
          step={0.01}
          format={(value) => `${Math.round(value * 100)} %`}
          onChange={(opacity) => patch({ opacity })}
        />
      </section>

      <AlignSection />

      {node.type === 'svg' && (
        <section>
          <SectionTitle>Color del adorno</SectionTitle>
          <ColorField
            label="Color"
            value={node.color ?? '#111827'}
            onChange={(color) => patch({ color })}
          />
          <p className="mt-1 text-[10px] leading-relaxed text-[#9b8ab0]">
            Recolorea los rellenos del SVG. Sin color elegido se ve el original.
          </p>
          <SvgPartsColors node={node} patch={patch} />
        </section>
      )}

      {node.type === 'text' && <TextProperties node={node} />}
      {(node.type === 'text' || node.type === 'rect' || node.type === 'ellipse' || node.type === 'star' || node.type === 'triangle' || node.type === 'heart' || node.type === 'diamond') && (
        <section className="space-y-2">
          <ColorField label="Color" value={node.fill} onChange={(fill) => patch({ fill })} />
          {node.type === 'text' && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => fillImageRef.current?.click()}
                className="h-8 rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950"
              >
                Relleno con imagen
              </button>
              {node.fillImageSrc ? (
                <button
                  type="button"
                  onClick={() => patch({ fillImageSrc: '' })}
                  className="h-8 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs text-rose-600 transition hover:bg-rose-100"
                >
                  Quitar imagen
                </button>
              ) : null}
              <input
                ref={fillImageRef}
                type="file"
                accept="image/*"
                className="hidden"
                aria-label="Imagen para rellenar el texto"
                onChange={async (event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  try {
                    const prepared = await prepareImage(file)
                    patch({ fillImageSrc: prepared.src })
                  } catch {
                    window.alert('No se pudo leer esa imagen. Probá con otra.')
                  }
                }}
              />
            </div>
          )}
          {node.fillGradient ? (
            <>
              <ColorField
                label="Degradado desde"
                value={node.fillGradient.stops[0]!.color}
                onChange={(color) =>
                  patch({
                    fillGradient: {
                      ...node.fillGradient!,
                      stops: node.fillGradient!.stops.map((stop, index) =>
                        index === 0 ? { ...stop, color } : stop,
                      ),
                    },
                  })
                }
              />
              <ColorField
                label="Degradado hasta"
                value={node.fillGradient.stops[node.fillGradient.stops.length - 1]!.color}
                onChange={(color) =>
                  patch({
                    fillGradient: {
                      ...node.fillGradient!,
                      stops: node.fillGradient!.stops.map((stop, index, stops) =>
                        index === stops.length - 1 ? { ...stop, color } : stop,
                      ),
                    },
                  })
                }
              />
              <SliderField
                label="Ángulo del degradado"
                value={node.fillGradient.angle}
                min={0}
                max={360}
                step={1}
                format={(value) => `${value}°`}
                onChange={(angle) =>
                  patch({ fillGradient: { ...node.fillGradient!, angle } })
                }
              />
              <ChipButton onClick={() => patch({ fillGradient: null })}>
                Quitar degradado
              </ChipButton>
            </>
          ) : (
            <ChipButton
              onClick={() =>
                patch({
                  fillGradient: {
                    stops: [
                      { offset: 0, color: node.fill },
                      { offset: 1, color: '#7c5cff' },
                    ],
                    angle: 135,
                  },
                })
              }
            >
              Degradado en el relleno
            </ChipButton>
          )}
          {(node.type === 'rect' || node.type === 'ellipse' || node.type === 'star' || node.type === 'triangle' || node.type === 'heart' || node.type === 'diamond') && (
            <ChipButton
              active={node.fill === '#00000000'}
              onClick={() => patch({ fill: '#00000000' })}
            >
              Sin relleno
            </ChipButton>
          )}
        </section>
      )}
      {(node.type === 'rect' || node.type === 'ellipse' || node.type === 'star' || node.type === 'triangle' || node.type === 'heart' || node.type === 'diamond') && (
        <section className="space-y-3">
          <SectionTitle>Borde</SectionTitle>
          <SliderField
            label="Grosor del borde"
            value={node.strokeWidth}
            min={0}
            max={40}
            step={1}
            format={(value) => `${value} px`}
            onChange={(strokeWidth) => patch({ strokeWidth })}
          />
          {node.strokeWidth > 0 && (
            <ColorField
              label="Color del borde"
              value={node.stroke}
              onChange={(stroke) => patch({ stroke })}
            />
          )}
          <OutlinesEditor strokes={node.strokes} baseWidth={node.strokeWidth} patch={patch} />
        </section>
      )}
      {node.type === 'rect' && (
        <section>
          <SliderField
            label="Esquinas"
            value={node.radius}
            min={0}
            max={Math.round(Math.min(node.width, node.height) / 2)}
            step={1}
            onChange={(radius) => patch({ radius })}
          />
        </section>
      )}
      {(node.type === 'rect' || node.type === 'ellipse' || node.type === 'star' || node.type === 'triangle' || node.type === 'heart' || node.type === 'diamond') && (
        <section>
          <SectionTitle>Sombra</SectionTitle>
          <ShadowPresets shadow={node.shadow ?? null} shadows={node.shadows} glowColor={node.fill} />
        </section>
      )}
      {node.type === 'image' && <ImageProperties node={node} />}
      {node.type === 'table' && <TableProperties node={node} />}
      {node.type === 'chart' && <ChartProperties node={node} />}

      <AnimationSection animation={node.animation} onPreview={onPreview} />

      <section className="flex flex-wrap gap-1.5">
        <IconButton label="Traer al frente" onClick={() => moveSelection('front')}>
          <ArrowUpToLine size={15} />
        </IconButton>
        <IconButton label="Enviar al fondo" onClick={() => moveSelection('back')}>
          <ArrowDownToLine size={15} />
        </IconButton>
        <IconButton label="Subir una capa (Ctrl+])" onClick={() => moveSelection('forward')}>
          <ArrowUp size={15} />
        </IconButton>
        <IconButton label="Bajar una capa (Ctrl+[)" onClick={() => moveSelection('backward')}>
          <ArrowDown size={15} />
        </IconButton>
        {node.type === 'group' && (
          <IconButton label="Desagrupar (Ctrl+Shift+G)" onClick={ungroupSelection}>
            <Ungroup size={15} />
          </IconButton>
        )}
        <IconButton label="Copiar estilo" onClick={copyStyle}>
          <Paintbrush size={15} />
        </IconButton>
        <IconButton
          label="Aplicar estilo copiado"
          disabled={!styleClipboard}
          onClick={applyStyle}
        >
          <PaintBucket size={15} />
        </IconButton>
        <IconButton label="Duplicar (Ctrl+D)" onClick={duplicateSelection}>
          <Copy size={15} />
        </IconButton>
        {selection.length > 0 && (
          <IconButton
            label="Bloquear / desbloquear"
            active={node.locked}
            onClick={() => {
              for (const id of selection) {
                run({
                  type: 'updateNode',
                  pageId: page.id,
                  nodeId: id,
                  patch: { locked: !node.locked },
                })
              }
            }}
          >
            <Lock size={15} />
          </IconButton>
        )}
        <IconButton label="Eliminar (Supr)" onClick={deleteSelection}>
          <Trash2 size={15} />
        </IconButton>
      </section>
    </div>
  )
}

const ALIGN_BUTTONS: Array<{ edge: AlignEdge; label: string; icon: typeof AlignLeft }> = [
  { edge: 'left', label: 'Alinear a la izquierda', icon: AlignStartVertical },
  { edge: 'center', label: 'Centrar horizontalmente', icon: AlignCenterVertical },
  { edge: 'right', label: 'Alinear a la derecha', icon: AlignEndVertical },
  { edge: 'top', label: 'Alinear arriba', icon: AlignStartHorizontal },
  { edge: 'middle', label: 'Centrar verticalmente', icon: AlignCenterHorizontal },
  { edge: 'bottom', label: 'Alinear abajo', icon: AlignEndHorizontal },
]

function AlignSection() {
  const alignSelection = useEditorStore((state) => state.alignSelection)
  const distributeSelection = useEditorStore((state) => state.distributeSelection)
  const selectionCount = useEditorStore((state) => state.selection.length)

  return (
    <section>
      <SectionTitle>Alinear</SectionTitle>
      <div className="grid grid-cols-3 gap-1.5">
        {ALIGN_BUTTONS.map(({ edge, label, icon: Icon }) => (
          <IconButton key={edge} label={label} onClick={() => alignSelection(edge)}>
            <Icon size={15} />
          </IconButton>
        ))}
      </div>
      {selectionCount >= 3 && (
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <ChipButton onClick={() => distributeSelection('horizontal')}>
            Distribuir ↔
          </ChipButton>
          <ChipButton onClick={() => distributeSelection('vertical')}>
            Distribuir ↕
          </ChipButton>
        </div>
      )}
      <p className="mt-1 text-[10px] text-[#9b8ab0]">
        Con uno solo alinea a la página; con varios, contra el grupo.
      </p>
    </section>
  )
}

function MultiPanel({ count, onPreview }: { count: number; onPreview?: () => void }) {
  const duplicateSelection = useEditorStore((state) => state.duplicateSelection)
  const deleteSelection = useEditorStore((state) => state.deleteSelection)
  const groupSelection = useEditorStore((state) => state.groupSelection)

  return (
    <div className="space-y-5">
      <section>
        <SectionTitle>Selección múltiple</SectionTitle>
        <p className="text-sm text-violet-950">
          {count} elementos seleccionados
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-[#7d6b91]">
          Se mueven, alinean y borran juntos. Para editar uno solo, hacé clic sobre él.
          Mantené Shift para sumar o quitar elementos.
        </p>
      </section>

      <AlignSection />

      <AnimationSection onPreview={onPreview} />

      <section className="flex flex-wrap gap-1.5">
        <IconButton label="Agrupar (Ctrl+G)" onClick={groupSelection}>
          <Group size={15} />
        </IconButton>
        <IconButton label="Duplicar (Ctrl+D)" onClick={duplicateSelection}>
          <Copy size={15} />
        </IconButton>
        <IconButton label="Eliminar (Supr)" onClick={deleteSelection}>
          <Trash2 size={15} />
        </IconButton>
      </section>
    </div>
  )
}

function TextProperties({ node }: { node: Extract<SceneNode, { type: 'text' }> }) {
  const patch = useEditorStore((state) => state.patchSelection)

  return (
    <section className="space-y-3">
      <SectionTitle>Texto</SectionTitle>
      <FontPicker value={node.fontFamily} onChange={(fontFamily) => patch({ fontFamily })} />

      <div className="flex items-center gap-2">
        <NumberField
          label="Tamaño"
          value={node.fontSize}
          min={4}
          max={500}
          onChange={(fontSize) => patch({ fontSize })}
        />
      </div>

      <div className="flex gap-1.5">
        <IconButton
          label="Negrita"
          active={node.fontWeight === 700}
          onClick={() => patch({ fontWeight: node.fontWeight === 700 ? 400 : 700 })}
        >
          <Bold size={15} />
        </IconButton>
        <IconButton
          label="Cursiva"
          active={node.fontStyle === 'italic'}
          onClick={() => patch({ fontStyle: node.fontStyle === 'italic' ? 'normal' : 'italic' })}
        >
          <Italic size={15} />
        </IconButton>
        <IconButton
          label="Subrayado"
          active={node.underline === true}
          onClick={() => patch({ underline: node.underline !== true })}
        >
          <Underline size={15} />
        </IconButton>
        <IconButton
          label="Tachado"
          active={node.linethrough === true}
          onClick={() => patch({ linethrough: node.linethrough !== true })}
        >
          <Strikethrough size={15} />
        </IconButton>
        <IconButton
          label="Línea superior"
          active={node.overline === true}
          onClick={() => patch({ overline: node.overline !== true })}
        >
          <span className="text-[11px] font-bold leading-none" style={{ textDecoration: 'overline' }}>
            A
          </span>
        </IconButton>
        <div className="mx-1 w-px bg-line" />
        <IconButton
          label="Alinear a la izquierda"
          active={node.textAlign === 'left'}
          onClick={() => patch({ textAlign: 'left' })}
        >
          <AlignLeft size={15} />
        </IconButton>
        <IconButton
          label="Centrar"
          active={node.textAlign === 'center'}
          onClick={() => patch({ textAlign: 'center' })}
        >
          <AlignCenter size={15} />
        </IconButton>
        <IconButton
          label="Alinear a la derecha"
          active={node.textAlign === 'right'}
          onClick={() => patch({ textAlign: 'right' })}
        >
          <AlignRight size={15} />
        </IconButton>
        <IconButton
          label="Justificar"
          active={node.textAlign === 'justify'}
          onClick={() => patch({ textAlign: 'justify' })}
        >
          <AlignJustify size={15} />
        </IconButton>
        <IconButton
          label="Texto vertical"
          active={node.textVertical === true}
          onClick={() => patch({ textVertical: node.textVertical !== true })}
        >
          <ArrowDown size={15} />
        </IconButton>
        <div className="mx-1 w-px bg-line" />
        <IconButton
          label="Todo en mayúsculas"
          onClick={() => patch({ text: node.text.toUpperCase() })}
        >
          <span className="text-[11px] font-bold leading-none">AA</span>
        </IconButton>
        <IconButton
          label="Todo en minúsculas"
          onClick={() => patch({ text: node.text.toLowerCase() })}
        >
          <span className="text-[11px] font-bold leading-none">aa</span>
        </IconButton>
      </div>

      <ChipButton
        active={node.textCurve !== null && node.textCurve !== undefined}
        onClick={() =>
          patch({
            textCurve: node.textCurve
              ? null
              : { radius: Math.round(Math.min(node.width, node.height) / 2) },
          })
        }
      >
        Texto curvo
      </ChipButton>
      {node.textCurve && (
        <>
          <SliderField
            label="Radio de la curva"
            value={node.textCurve.radius}
            min={60}
            max={800}
            step={5}
            format={(value) => `${value} px`}
            onChange={(radius) => patch({ textCurve: { radius } })}
          />
          <textarea
            value={node.text}
            onChange={(event) => patch({ text: event.target.value })}
            rows={2}
            aria-label="Texto curvo a editar"
            className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
          />
          <p className="text-[10px] leading-relaxed text-[#9b8ab0]">
            El texto curvo se edita acá arriba; el doble clic no funciona sobre el arco.
          </p>
        </>
      )}

      {(node.underline === true || node.linethrough === true || node.overline === true) && (
        <div className="space-y-2">
          <ColorField
            label="Color de la línea"
            value={node.textDecorationColor ?? node.fill}
            onChange={(textDecorationColor) => patch({ textDecorationColor })}
          />
          {node.textDecorationColor && (
            <button
              type="button"
              onClick={() => patch({ textDecorationColor: null })}
              className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:text-violet-950"
            >
              Línea del mismo color que el texto
            </button>
          )}
        </div>
      )}

      <SliderField
        label="Interlineado"
        value={node.lineHeight}
        min={0.8}
        max={2.5}
        step={0.05}
        format={(value) => value.toFixed(2)}
        onChange={(lineHeight) => patch({ lineHeight })}
      />
      <SliderField
        label="Entre letras"
        value={node.letterSpacing ?? 0}
        min={-10}
        max={80}
        step={1}
        format={(value) => `${value} px`}
        onChange={(letterSpacing) => patch({ letterSpacing })}
      />

      <div className="space-y-2 border-t border-line pt-3">
        <SectionTitle>Fondo del texto</SectionTitle>
        {node.textBackground ? (
          <>
            <ColorField
              label="Resaltado"
              value={node.textBackground}
              onChange={(textBackground) => patch({ textBackground })}
            />
            <button
              type="button"
              onClick={() => patch({ textBackground: null })}
              className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:text-violet-950"
            >
              Quitar resaltado
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => patch({ textBackground: '#c6ff00' })}
            className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:text-violet-950"
          >
            Agregar resaltado
          </button>
        )}
      </div>
      <TextEffects node={node} />
      <p className="text-[10px] leading-relaxed text-[#9b8ab0]">
        Doble clic en el lienzo para editar el texto.
      </p>
    </section>
  )
}

const OUTLINE_WIDTHS = [0, 2, 4, 8] as const

const SHADOW_PRESETS: Array<{ label: string; value: TextShadow | null }> = [
  { label: 'Sin sombra', value: null },
  { label: 'Suave', value: { color: '#000000', blur: 16, offsetX: 0, offsetY: 6 } },
  { label: 'Dura', value: { color: '#000000', blur: 0, offsetX: 8, offsetY: 8 } },
  { label: 'Brillo', value: { color: '#7c5cff', blur: 28, offsetX: 0, offsetY: 0 } },
]

function TextEffects({ node }: { node: Extract<SceneNode, { type: 'text' }> }) {
  const patch = useEditorStore((state) => state.patchSelection)
  const outline = node.strokeWidth ?? 0
  const shadow = node.shadow ?? null

  return (
    <div className="space-y-3 border-t border-line pt-3">
      <div>
        <SectionTitle>Contorno</SectionTitle>
        <div className="flex flex-wrap gap-1.5">
          {OUTLINE_WIDTHS.map((width) => (
            <button
              key={width}
              type="button"
              onClick={() => patch({ strokeWidth: width })}
              className={`h-8 min-w-10 rounded-lg border px-2 text-xs transition ${
                outline === width
                  ? 'border-accent/60 bg-accent/25 text-violet-950'
                  : 'border-line bg-surface-2 text-violet-800 hover:text-violet-950'
              }`}
            >
              {width === 0 ? 'Sin' : width}
            </button>
          ))}
        </div>
        {outline > 0 && (
          <div className="mt-2">
            <ColorField
              label="Color del contorno"
              value={node.stroke ?? '#000000'}
              onChange={(stroke) => patch({ stroke })}
            />
          </div>
        )}
        <OutlinesEditor strokes={node.strokes} baseWidth={outline} patch={patch} />
      </div>

      <div>
        <div className="mb-1 text-xs text-violet-800">Estilos rápidos</div>
        <div className="flex flex-wrap gap-1.5">
          <ChipButton
            onClick={() => {
              const glowColor = /^#[0-9a-fA-F]{3,8}$/.test(node.fill) ? node.fill : '#22d3ee'
              patch({
                shadow: { color: glowColor, blur: 28, offsetX: 0, offsetY: 0 },
                stroke: glowColor,
                strokeWidth: Math.max(2, node.strokeWidth ?? 0),
              })
            }}
          >
            Neón
          </ChipButton>
          <ChipButton
            onClick={() =>
              patch({
                shadows: [
                  { color: '#000000', blur: 0, offsetX: 3, offsetY: 3 },
                  { color: '#000000b3', blur: 0, offsetX: 6, offsetY: 6 },
                  { color: '#00000066', blur: 0, offsetX: 9, offsetY: 9 },
                ],
              })
            }
          >
            3D
          </ChipButton>
          <ChipButton
            onClick={() =>
              patch({ fill: '#00000000', strokeWidth: Math.max(2, node.strokeWidth ?? 0) })
            }
          >
            Hueco
          </ChipButton>
        </div>
      </div>

      <div>
        <SectionTitle>Sombra</SectionTitle>
        <ShadowPresets shadow={shadow} shadows={node.shadows} glowColor={node.fill} />
      </div>
    </div>
  )
}

/** Contornos adicionales apilados detrás del principal (hasta 6). */
function OutlinesEditor({
  strokes,
  baseWidth,
  patch,
}: {
  strokes?: Array<{ color: string; width: number }>
  baseWidth: number
  patch: (patch: NodePatch) => void
}) {
  const list = strokes ?? []
  const hex6 = (value: string) => (/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#111827')
  const update = (index: number, next: { color: string; width: number }) =>
    patch({ strokes: list.map((stroke, i) => (i === index ? next : stroke)) })

  return (
    <div className="mt-2">
      <div className="mb-1 text-xs text-violet-800">Contornos extra</div>
      {list.map((stroke, i) => (
        <div key={i} className="mb-1.5 flex items-center gap-2">
          <input
            type="color"
            aria-label={`Color del contorno extra ${i + 1}`}
            value={hex6(stroke.color)}
            onChange={(event) => update(i, { ...stroke, color: event.target.value })}
            className="h-7 w-9 shrink-0 cursor-pointer rounded-md border border-line bg-surface-2 p-0.5"
          />
          <input
            type="number"
            aria-label={`Grosor del contorno extra ${i + 1}`}
            value={stroke.width}
            min={1}
            max={200}
            onChange={(event) => {
              const width = Number(event.target.value)
              if (Number.isFinite(width)) {
                update(i, { ...stroke, width: Math.max(1, Math.min(200, width)) })
              }
            }}
            className="w-16 rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
          />
          <span className="text-[11px] text-[#7d6b91]">px</span>
          <button
            type="button"
            aria-label={`Quitar contorno extra ${i + 1}`}
            title="Quitar contorno"
            onClick={() => patch({ strokes: list.filter((_, j) => j !== i) })}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-100 text-rose-600 transition hover:bg-rose-200"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={list.length >= 6}
        onClick={() =>
          patch({
            strokes: [
              ...list,
              {
                color: '#111827',
                width: Math.min(200, (list[list.length - 1]?.width ?? baseWidth) + 8),
              },
            ],
          })
        }
        className="h-8 w-full rounded-lg border border-dashed border-line bg-surface-2/60 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-40"
      >
        + Agregar contorno
      </button>
    </div>
  )
}

function ShadowPresets({
  shadow,
  shadows,
  glowColor = '#7c5cff',
}: {
  shadow: TextShadow | null
  shadows?: TextShadow[]
  glowColor?: string
}) {
  const patch = useEditorStore((state) => state.patchSelection)

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {SHADOW_PRESETS.map((preset) => {
          const active = JSON.stringify(shadow) === JSON.stringify(preset.value)
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                patch({
                  // El brillo toma el color del elemento si todavía no hay sombra.
                  shadow:
                    preset.label === 'Brillo' && !shadow
                      ? { ...preset.value!, color: glowColor }
                      : preset.value,
                })
              }
              className={`h-8 rounded-lg border px-2.5 text-xs transition ${
                active
                  ? 'border-accent/60 bg-accent/25 text-violet-950'
                  : 'border-line bg-surface-2 text-violet-800 hover:text-violet-950'
              }`}
            >
              {preset.label}
            </button>
          )
        })}
      </div>

      {shadow && (
        <div className="mt-2 space-y-3">
          <ColorField
            label="Color de la sombra"
            value={shadow.color}
            onChange={(color) => patch({ shadow: { ...shadow, color } })}
          />
          <SliderField
            label="Difuminado"
            value={shadow.blur}
            min={0}
            max={80}
            step={1}
            onChange={(blur) => patch({ shadow: { ...shadow, blur } })}
          />
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="X"
              value={shadow.offsetX}
              min={-80}
              max={80}
              onChange={(offsetX) => patch({ shadow: { ...shadow, offsetX } })}
            />
            <NumberField
              label="Y"
              value={shadow.offsetY}
              min={-80}
              max={80}
              onChange={(offsetY) => patch({ shadow: { ...shadow, offsetY } })}
            />
          </div>
        </div>
      )}

      {shadows !== undefined && (
        <div className="space-y-2 border-t border-line pt-2">
          <span className="text-xs text-violet-800">Sombras adicionales</span>
          {(shadows ?? []).map((extra, index) => (
            <div key={index} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <ColorField
                  label={`Sombra ${index + 2}`}
                  value={extra.color}
                  onChange={(color) =>
                    patch({
                      shadows: (shadows ?? []).map((item, itemIndex) =>
                        itemIndex === index ? { ...item, color } : item,
                      ),
                    })
                  }
                />
              </div>
              <IconButton
                label="Quitar sombra adicional"
                onClick={() =>
                  patch({ shadows: (shadows ?? []).filter((_, itemIndex) => itemIndex !== index) })
                }
              >
                <Trash2 size={13} />
              </IconButton>
            </div>
          ))}
          {(shadows ?? []).length < 3 && (
            <ChipButton
              onClick={() =>
                patch({
                  shadows: [
                    ...(shadows ?? []),
                    { color: '#000000', blur: 20, offsetX: 10, offsetY: 10 },
                  ],
                })
              }
            >
              + Agregar sombra
            </ChipButton>
          )}
        </div>
      )}
    </>
  )
}

const FILTER_PRESETS: Array<{ label: string; value: NonNullable<Extract<SceneNode, { type: 'image' }>['filters']> }> = [
  { label: 'Original', value: {} },
  { label: 'Vivo', value: { saturation: 0.35, contrast: 0.1 } },
  { label: 'Suave', value: { brightness: 0.08, contrast: -0.05, saturation: -0.1 } },
  { label: 'Apagado', value: { brightness: -0.08, saturation: -0.25 } },
  { label: 'Retro', value: { sepia: true, contrast: 0.05 } },
  { label: 'Blanco y negro', value: { grayscale: true } },
]

/** Lista los rellenos/trazo de un SVG para colorearlos por separado. */
function SvgPartsColors({
  node,
  patch,
}: {
  node: Extract<SceneNode, { type: 'svg' }>
  patch: (patch: NodePatch) => void
}) {
  const parts = useMemo(() => {
    const out: Array<{ index: number; value: string }> = []
    const regex = /\b(fill|stroke)="([^"]*)"/gi
    let match: RegExpExecArray | null
    let counter = 0
    while ((match = regex.exec(node.src)) !== null) {
      const index = counter++
      if (/none/i.test(match[2] ?? '')) continue
      if (out.length < 24) out.push({ index, value: match[2] ?? '#111827' })
    }
    return out
  }, [node.src])

  if (parts.length === 0) return null

  const toHex6 = (value: string): string => {
    if (/^#[0-9a-fA-F]{6}$/.test(value)) return value
    if (/^#[0-9a-fA-F]{3}$/.test(value)) return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`
    return '#111827'
  }

  return (
    <div className="mt-3">
      <SectionTitle>Colores por parte</SectionTitle>
      <div className="space-y-1.5">
        {parts.map((part, position) => (
          <div key={part.index} className="flex items-center justify-between gap-2">
            <span className="text-xs text-violet-800">Parte {position + 1}</span>
            <input
              type="color"
              aria-label={`Color de la parte ${position + 1}`}
              value={toHex6(node.partColors?.[String(part.index)] ?? node.color ?? part.value)}
              onChange={(event) =>
                patch({
                  partColors: {
                    ...(node.partColors ?? {}),
                    [String(part.index)]: event.target.value,
                  },
                })
              }
              className="h-7 w-10 cursor-pointer rounded-md border border-line bg-surface-2 p-0.5"
            />
          </div>
        ))}
      </div>
      <p className="mt-1 text-[10px] leading-relaxed text-[#9b8ab0]">
        Cada parte guarda su color. Las que no tocaste usan el color general
        de arriba (o el original del dibujo).
      </p>
    </div>
  )
}

/** Editor de tabla: filas, columnas, colores y textos de cada celda. */
function TableProperties({ node }: { node: Extract<SceneNode, { type: 'table' }> }) {
  const patch = useEditorStore((state) => state.patchSelection)

  function resize(rows: number, cols: number) {
    const cells = Array.from({ length: rows * cols }, (_, i) => node.cells[i] ?? '')
    patch({ rows, cols, cells })
  }

  return (
    <section className="space-y-3 border-t border-line pt-3">
      <SectionTitle>Tabla</SectionTitle>
      <SliderField
        label="Filas"
        value={node.rows}
        min={1}
        max={12}
        step={1}
        format={(value) => `${Math.round(value)}`}
        onChange={(rows) => resize(Math.round(rows), node.cols)}
      />
      <SliderField
        label="Columnas"
        value={node.cols}
        min={1}
        max={8}
        step={1}
        format={(value) => `${Math.round(value)}`}
        onChange={(cols) => resize(node.rows, Math.round(cols))}
      />
      <ColorField
        label="Fondo del encabezado"
        value={node.headerFill ?? '#241d2e'}
        onChange={(headerFill) => patch({ headerFill })}
      />
      <ColorField
        label="Fondo de las celdas"
        value={node.cellFill ?? '#ffffff'}
        onChange={(cellFill) => patch({ cellFill })}
      />
      <ColorField
        label="Color del texto"
        value={node.textColor ?? '#241d2e'}
        onChange={(textColor) => patch({ textColor })}
      />
      <SliderField
        label="Tamaño de letra"
        value={node.fontSize ?? 28}
        min={10}
        max={80}
        step={1}
        format={(value) => `${Math.round(value)} px`}
        onChange={(fontSize) => patch({ fontSize })}
      />
      <div>
        <div className="mb-1 text-xs text-violet-800">Textos de las celdas</div>
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${node.cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: node.rows * node.cols }, (_, i) => node.cells[i] ?? '').map(
            (cell, i) => (
              <input
                key={i}
                value={cell}
                aria-label={`Celda ${i + 1}`}
                onChange={(event) => {
                  const cells = [...node.cells]
                  cells[i] = event.target.value
                  patch({ cells })
                }}
                className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
              />
            ),
          )}
        </div>
      </div>
    </section>
  )
}

/** Editor de gráfico: datos (etiqueta + valor) y colores. */
function ChartProperties({ node }: { node: Extract<SceneNode, { type: 'chart' }> }) {
  const patch = useEditorStore((state) => state.patchSelection)

  function updateBar(index: number, label: string, value: number) {
    patch({
      labels: node.labels.map((item, i) => (i === index ? label : item)),
      values: node.values.map((item, i) => (i === index ? value : item)),
    })
  }

  return (
    <section className="space-y-3 border-t border-line pt-3">
      <SectionTitle>Gráfico</SectionTitle>
      <ColorField
        label="Color de las barras"
        value={node.barColor ?? '#7c5cff'}
        onChange={(barColor) => patch({ barColor })}
      />
      <ColorField
        label="Color del texto"
        value={node.textColor ?? '#241d2e'}
        onChange={(textColor) => patch({ textColor })}
      />
      <SliderField
        label="Tamaño de letra"
        value={node.fontSize ?? 26}
        min={10}
        max={80}
        step={1}
        format={(value) => `${Math.round(value)} px`}
        onChange={(fontSize) => patch({ fontSize })}
      />
      <div>
        <div className="mb-1 text-xs text-violet-800">Datos</div>
        <div className="space-y-1.5">
          {node.values.map((value, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input
                value={node.labels[i] ?? ''}
                aria-label={`Etiqueta ${i + 1}`}
                onChange={(event) => updateBar(i, event.target.value, value)}
                className="w-full min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
              />
              <input
                type="number"
                value={value}
                aria-label={`Valor ${i + 1}`}
                min={0}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  if (Number.isFinite(next)) updateBar(i, node.labels[i] ?? '', Math.max(0, next))
                }}
                className="w-20 shrink-0 rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                aria-label={`Quitar barra ${i + 1}`}
                title="Quitar barra"
                disabled={node.values.length <= 1}
                onClick={() =>
                  patch({
                    labels: node.labels.filter((_, j) => j !== i),
                    values: node.values.filter((_, j) => j !== i),
                  })
                }
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600 transition hover:bg-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={node.values.length >= 8}
          onClick={() =>
            patch({
              labels: [...node.labels, `Dato ${node.values.length + 1}`],
              values: [...node.values, 50],
            })
          }
          className="mt-2 h-8 w-full rounded-lg border border-dashed border-line bg-surface-2/60 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-40"
        >
          + Agregar barra
        </button>
      </div>
    </section>
  )
}

function ImageProperties({ node }: { node: Extract<SceneNode, { type: 'image' }> }) {
  const patch = useEditorStore((state) => state.patchSelection)
  const patchNodeById = useEditorStore((state) => state.patchNodeById)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [savedToLibrary, setSavedToLibrary] = useState(false)
  const [bgBusy, setBgBusy] = useState(false)
  const [bgStatus, setBgStatus] = useState('')
  const [bgError, setBgError] = useState<string | null>(null)
  const values = node.filters ?? {}
  const crop = node.crop ?? { left: 0, top: 0, right: 0, bottom: 0 }
  const radius = node.radius ?? 0
  const maxRadius = Math.round(Math.min(node.width, node.height) / 2)

  async function saveToLibrary() {
    const name = window.prompt('Nombre para tu librería:', 'Mi imagen')?.trim()
    if (!name) return
    try {
      await saveAsset({
        id: createId('a'),
        name: name.slice(0, 120),
        src: node.src,
        width: node.naturalWidth,
        height: node.naturalHeight,
      })
      setSavedToLibrary(true)
      setTimeout(() => setSavedToLibrary(false), 2500)
    } catch {
      window.alert('No se pudo guardar en la librería. Probá de nuevo.')
    }
  }

  async function replaceImage(file: File) {
    const state = useEditorStore.getState()
    const pageId = state.doc.pages[state.activePageIndex]?.id
    const nodeId = node.id
    if (!pageId) return
    const patchOriginal = (value: NodePatch) => patchNodeById(pageId, nodeId, value)
    try {
      const prepared = await prepareImage(file)
      const base = {
        src: prepared.src,
        naturalWidth: prepared.width,
        naturalHeight: prepared.height,
      }
      // En marcos (forma o esquinas redondeadas) la foto cubre la caja y el
      // sobrante se recorta, como un fondo de marco. En fotos sueltas entra
      // entera, sin deformarse y con el mismo centro.
      if ((node.frameShape && node.frameShape !== 'rect') || (node.radius ?? 0) > 0 || node.clipPathData) {
        patchOriginal({
          ...base,
          crop: coverCropFor(node.width, node.height, prepared.width, prepared.height),
        })
        return
      }
      const scale = Math.min(node.width / prepared.width, node.height / prepared.height)
      const width = Math.max(1, Math.round(prepared.width * scale))
      const height = Math.max(1, Math.round(prepared.height * scale))
      patchOriginal({
        ...base,
        width,
        height,
        x: Math.round(node.x + node.width / 2 - width / 2),
        y: Math.round(node.y + node.height / 2 - height / 2),
        crop: { left: 0, top: 0, right: 0, bottom: 0 },
      })
    } catch {
      window.alert('No se pudo leer esa imagen. Probá con otra.')
    }
  }

  async function removeBackground(sinColor = false) {
    const state = useEditorStore.getState()
    const pageId = state.doc.pages[state.activePageIndex]?.id
    const nodeId = node.id
    if (!pageId) return
    const patchOriginal = (value: NodePatch) => patchNodeById(pageId, nodeId, value)
    setBgBusy(true)
    setBgError(null)
    setBgStatus('Leyendo la foto…')
    try {
      const response = await fetch(node.src)
      if (!response.ok) throw new Error(`No se pudo leer la imagen (${response.status})`)
      const source = await response.blob()
      const cutout = await removeImageBackground(source, (key, percent) => {
        setBgStatus(
          key.includes('fetch')
            ? `Descargando el modelo${percent !== null ? `… ${percent}%` : '…'}`
            : `Quitando el fondo${percent !== null ? `… ${percent}%` : '…'}`,
        )
      })
      const finalImage = sinColor ? await toGrayscaleImage(cutout) : cutout
      const prepared = await prepareImage(finalImage)
      const base = {
        src: prepared.src,
        naturalWidth: prepared.width,
        naturalHeight: prepared.height,
      }
      if ((node.frameShape && node.frameShape !== 'rect') || (node.radius ?? 0) > 0 || node.clipPathData) {
        patchOriginal({
          ...base,
          crop: coverCropFor(node.width, node.height, prepared.width, prepared.height),
        })
      } else {
        const scale = Math.min(node.width / prepared.width, node.height / prepared.height)
        const width = Math.max(1, Math.round(prepared.width * scale))
        const height = Math.max(1, Math.round(prepared.height * scale))
        patchOriginal({
          ...base,
          width,
          height,
          x: Math.round(node.x + node.width / 2 - width / 2),
          y: Math.round(node.y + node.height / 2 - height / 2),
          crop: { left: 0, top: 0, right: 0, bottom: 0 },
        })
      }
    } catch {
      setBgError(
        'No se pudo quitar el fondo. Puede ser la conexión (el modelo se descarga la primera vez) o que la foto sea muy grande. Probá de nuevo.',
      )
    } finally {
      setBgBusy(false)
      setBgStatus('')
    }
  }

  return (
    <section className="space-y-3 border-t border-line pt-3">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Cambiar imagen"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void replaceImage(file)
        }}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-left text-violet-800 transition hover:border-accent/60 hover:text-violet-950"
      >
        <ImagePlus size={20} />
        <span className="text-[11px] leading-tight">
          Cambiar imagen
          <span className="block text-[#7d6b91]">Mantiene el lugar y el tamaño</span>
        </span>
      </button>
      <button
        type="button"
        disabled={bgBusy}
        onClick={() => void removeBackground()}
        className="flex w-full items-center gap-2 rounded-xl bg-gradient-to-r from-accent to-accent-2 px-3 py-2.5 text-left text-white shadow-lg shadow-accent/25 transition hover:brightness-110 disabled:opacity-60"
      >
        <Scissors size={20} />
        <span className="text-[11px] leading-tight">
          {bgBusy ? (bgStatus || 'Quitando el fondo…') : 'Quitar fondo'}
          <span className="block text-white/80">
            {bgBusy ? 'No cierres esta pestaña' : 'Deja solo la persona u objeto, sin el fondo'}
          </span>
        </span>
      </button>
      <button
        type="button"
        disabled={bgBusy}
        onClick={() => void removeBackground(true)}
        className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-left text-violet-800 transition hover:border-accent/60 hover:text-violet-950 disabled:opacity-60"
      >
        <Contrast size={20} />
        <span className="text-[11px] leading-tight">
          Quitar fondo y color
          <span className="block text-[#7d6b91]">
            Recorta y deja la imagen en blanco y negro, para siluetas
          </span>
        </span>
      </button>
      {bgError && <p className="text-[11px] leading-relaxed text-rose-500">{bgError}</p>}
      <button
        type="button"
        onClick={() => void saveToLibrary()}
        className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950"
      >
        {savedToLibrary ? 'Guardada en Mis imágenes ✓' : 'Guardar en Mis imágenes'}
      </button>

      <SectionTitle>Forma de la imagen</SectionTitle>
      <p className="text-[11px] leading-relaxed text-[#7d6b91]">
        Doble clic en la foto para reencuadrarla dentro del marco: mové el mouse y
        hacé clic para soltar.
      </p>
      <SliderField
        label="Esquinas"
        value={Math.min(radius, maxRadius)}
        min={0}
        max={maxRadius}
        step={1}
        onChange={(next) => patch({ radius: next })}
      />
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => patch({ radius: 0, frameShape: 'rect' })}
          className="h-8 rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:text-violet-950"
        >
          Recta
        </button>
        <button
          type="button"
          onClick={() => patch({ radius: Math.round(Math.min(node.width, node.height) * 0.08), frameShape: 'rect' })}
          className="h-8 rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:text-violet-950"
        >
          Suave
        </button>
        <button
          type="button"
          onClick={() => patch({ radius: maxRadius, frameShape: 'circle' })}
          className="h-8 rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:text-violet-950"
        >
          Círculo
        </button>
        <ChipButton
          active={node.frameShape === 'star'}
          onClick={() => patch({ frameShape: 'star' })}
        >
          Estrella
        </ChipButton>
        <ChipButton
          active={node.frameShape === 'heart'}
          onClick={() => patch({ frameShape: 'heart' })}
        >
          Corazón
        </ChipButton>
        <ChipButton
          active={node.frameShape === 'triangle'}
          onClick={() => patch({ frameShape: 'triangle' })}
        >
          Triángulo
        </ChipButton>
      </div>

      <SectionTitle>Recorte</SectionTitle>
      <SliderField
        label="Izquierda"
        value={Math.round(crop.left * 100)}
        min={0}
        max={45}
        step={1}
        format={(value) => `${value} %`}
        onChange={(percent) => patch({ crop: { ...crop, left: percent / 100 } })}
      />
      <SliderField
        label="Derecha"
        value={Math.round(crop.right * 100)}
        min={0}
        max={45}
        step={1}
        format={(value) => `${value} %`}
        onChange={(percent) => patch({ crop: { ...crop, right: percent / 100 } })}
      />
      <SliderField
        label="Arriba"
        value={Math.round(crop.top * 100)}
        min={0}
        max={45}
        step={1}
        format={(value) => `${value} %`}
        onChange={(percent) => patch({ crop: { ...crop, top: percent / 100 } })}
      />
      <SliderField
        label="Abajo"
        value={Math.round(crop.bottom * 100)}
        min={0}
        max={45}
        step={1}
        format={(value) => `${value} %`}
        onChange={(percent) => patch({ crop: { ...crop, bottom: percent / 100 } })}
      />
      <ChipButton
        onClick={() => patch({ crop: { left: 0, top: 0, right: 0, bottom: 0 } })}
      >
        Sin recorte
      </ChipButton>

      <SectionTitle>Ajustes de imagen</SectionTitle>
      <div className="flex flex-wrap gap-1.5">
        {FILTER_PRESETS.map((preset) => (
          <ChipButton
            key={preset.label}
            active={JSON.stringify(values) === JSON.stringify(preset.value)}
            onClick={() => patch({ filters: preset.value })}
          >
            {preset.label}
          </ChipButton>
        ))}
      </div>
      <SliderField
        label="Brillo"
        value={values.brightness ?? 0}
        min={-1}
        max={1}
        step={0.01}
        format={(value) => `${Math.round(value * 100)} %`}
        onChange={(brightness) => patch({ filters: { ...values, brightness } })}
      />
      <SliderField
        label="Contraste"
        value={values.contrast ?? 0}
        min={-1}
        max={1}
        step={0.01}
        format={(value) => `${Math.round(value * 100)} %`}
        onChange={(contrast) => patch({ filters: { ...values, contrast } })}
      />
      <SliderField
        label="Saturación"
        value={values.saturation ?? 0}
        min={-1}
        max={1}
        step={0.01}
        format={(value) => `${Math.round(value * 100)} %`}
        onChange={(saturation) => patch({ filters: { ...values, saturation } })}
      />
      <SliderField
        label="Desenfoque"
        value={values.blur ?? 0}
        min={0}
        max={1}
        step={0.01}
        format={(value) => `${Math.round(value * 100)} %`}
        onChange={(blur) => patch({ filters: { ...values, blur } })}
      />
      <SliderField
        label="Temperatura"
        value={values.temperature ?? 0}
        min={-1}
        max={1}
        step={0.01}
        format={(value) => `${Math.round(value * 100)} %`}
        onChange={(temperature) => patch({ filters: { ...values, temperature } })}
      />
      <SliderField
        label="Nitidez"
        value={values.sharpness ?? 0}
        min={-1}
        max={1}
        step={0.01}
        format={(value) => `${Math.round(value * 100)} %`}
        onChange={(sharpness) => patch({ filters: { ...values, sharpness } })}
      />
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => patch({ filters: { ...values, grayscale: !values.grayscale } })}
          className={`h-8 rounded-lg border px-2.5 text-xs transition ${
            values.grayscale
              ? 'border-accent/60 bg-accent/25 text-violet-950'
              : 'border-line bg-surface-2 text-violet-800 hover:text-violet-950'
          }`}
        >
          Blanco y negro
        </button>
        <button
          type="button"
          onClick={() => patch({ filters: {} })}
          className="h-8 rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:text-violet-950"
        >
          Restablecer
        </button>
      </div>

      <SectionTitle>Sombra</SectionTitle>
      <ShadowPresets shadow={node.shadow ?? null} />
    </section>
  )
}

const GRADIENT_PRESETS: Array<PageGradient & { label: string }> = [
  { label: 'Genag', from: '#c6ff00', to: '#0b0b0d', angle: 135 },
  { label: 'Violeta', from: '#7c5cff', to: '#22d3ee', angle: 135 },
  { label: 'Atardecer', from: '#f43f5e', to: '#f59e0b', angle: 115 },
  { label: 'Bosque', from: '#14532d', to: '#bef264', angle: 135 },
  { label: 'Papel', from: '#f6ede2', to: '#c97b5a', angle: 120 },
  { label: 'Océano', from: '#0ea5e9', to: '#1e3a8a', angle: 120 },
  { label: 'Rosa pastel', from: '#f9a8d4', to: '#c084fc', angle: 120 },
  { label: 'Dorado', from: '#fbbf24', to: '#92400e', angle: 115 },
  { label: 'Noche', from: '#312e81', to: '#0b0b14', angle: 130 },
  { label: 'Menta', from: '#6ee7b7', to: '#0f766e', angle: 120 },
  { label: 'Lavanda', from: '#ddd6fe', to: '#8b5cf6', angle: 125 },
  { label: 'Tierra', from: '#d6a05a', to: '#78350f', angle: 115 },
  { label: 'Oro metálico', from: '#f6e27a', to: '#b8860b', angle: 120 },
  { label: 'Plateado', from: '#f4f4f4', to: '#8a8d93', angle: 120 },
  { label: 'Cobre', from: '#e8b48c', to: '#9a5b33', angle: 120 },
  { label: 'Oro rosa', from: '#f6c9b8', to: '#b76e79', angle: 120 },
  { label: 'Bronce', from: '#d9a05b', to: '#7a4a21', angle: 120 },
  { label: 'Blanco suave', from: '#ffffff', to: '#e5e7eb', angle: 120 },
]

/**
 * Animaciones de los elementos seleccionados. Al elegir un preset se aplica a
 * toda la selección; la espera permite que los elementos entren uno por uno.
 */
function AnimationSection({
  animation,
  onPreview,
}: {
  animation?: NodeAnimation | null
  onPreview?: () => void
}) {
  const patch = useEditorStore((state) => state.patchSelection)
  const current = animation ?? null
  const looping = current ? isLoopPreset(current.preset) : false

  function apply(preset: MotionPreset | null) {
    patch({
      animation:
        preset === null
          ? null
          : {
              preset,
              delay: current?.delay ?? 0,
              duration: current?.duration ?? MOTION_DURATION,
              intensity: current?.intensity,
              repeat: current?.repeat,
              direction: current?.direction,
              path: current?.path,
            },
    })
  }

  const entrance = MOTION_PRESETS.filter((preset) => preset.kind === 'entrada')
  const loops = MOTION_PRESETS.filter((preset) => preset.kind === 'continuo')
  const exits = MOTION_PRESETS.filter((preset) => preset.kind === 'salida')
  const showDirection = current?.preset === 'slide' || current?.preset === 'slideOut'

  return (
    <section className="space-y-3 border-t border-line pt-3">
      <SectionTitle>Animación</SectionTitle>
      <p className="text-[10px] text-[#7d6b91]">Entrada</p>
      <div className="flex flex-wrap gap-1.5">
        <ChipButton active={!current} onClick={() => apply(null)}>
          Ninguna
        </ChipButton>
        {entrance.map((preset) => (
          <ChipButton key={preset.id} active={current?.preset === preset.id} onClick={() => apply(preset.id)}>
            {preset.label}
          </ChipButton>
        ))}
      </div>
      <p className="text-[10px] text-[#7d6b91]">Movimiento continuo (durante todo el video)</p>
      <div className="flex flex-wrap gap-1.5">
        {loops.map((preset) => (
          <ChipButton key={preset.id} active={current?.preset === preset.id} onClick={() => apply(preset.id)}>
            {preset.label}
          </ChipButton>
        ))}
      </div>
      <p className="text-[10px] text-[#7d6b91]">Salida</p>
      <div className="flex flex-wrap gap-1.5">
        {exits.map((preset) => (
          <ChipButton key={preset.id} active={current?.preset === preset.id} onClick={() => apply(preset.id)}>
            {preset.label}
          </ChipButton>
        ))}
      </div>

      {current && (
        <div className="space-y-3">
          <SliderField
            label="Espera antes de entrar"
            value={current.delay}
            min={0}
            max={3}
            step={0.1}
            format={(value) => `${value.toFixed(1)} s`}
            onChange={(delay) => patch({ animation: { ...current, delay } })}
          />
          {!looping && (
            <>
              <SliderField
                label="Duración"
                value={current.duration}
                min={0.2}
                max={5}
                step={0.1}
                format={(value) => `${value.toFixed(1)} s`}
                onChange={(duration) => patch({ animation: { ...current, duration } })}
              />
              <SliderField
                label="Repeticiones"
                value={current.repeat ?? 1}
                min={1}
                max={5}
                step={1}
                format={(value) => `${Math.round(value)}`}
                onChange={(repeat) =>
                  patch({ animation: { ...current, repeat: Math.round(repeat) } })
                }
              />
            </>
          )}
          <SliderField
            label="Intensidad"
            value={current.intensity ?? 1}
            min={0.2}
            max={3}
            step={0.1}
            format={(value) => `${value.toFixed(1)}×`}
            onChange={(intensity) => patch({ animation: { ...current, intensity } })}
          />
          {showDirection && (
            <div>
              <div className="mb-1 text-xs text-violet-800">Dirección</div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['left', 'Izquierda'],
                    ['right', 'Derecha'],
                    ['up', 'Arriba'],
                    ['down', 'Abajo'],
                  ] as const
                ).map(([value, label]) => (
                  <ChipButton
                    key={value}
                    active={(current.direction ?? 'left') === value}
                    onClick={() => patch({ animation: { ...current, direction: value } })}
                  >
                    {label}
                  </ChipButton>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {onPreview && (
        <button
          type="button"
          onClick={onPreview}
          className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950"
        >
          Reproducir animaciones
        </button>
      )}
      <p className="text-[10px] leading-relaxed text-[#9b8ab0]">
        Las animaciones se ven en el video (Descargar → Video). La imagen que descargás
        queda con todo en su lugar.
      </p>
    </section>
  )
}

function PagePanel({ onPreview }: { onPreview?: () => void }) {
  const page = useEditorStore((state) => state.doc.pages[state.activePageIndex] ?? state.doc.pages[0])
  const setBackground = useEditorStore((state) => state.setBackground)
  const setPageSize = useEditorStore((state) => state.setPageSize)
  const replaceText = useEditorStore((state) => state.replaceText)
  const init = useEditorStore((state) => state.init)
  const docId = useEditorStore((state) => state.doc.id)
  const [findText, setFindText] = useState('')
  const [replaceWith, setReplaceWith] = useState('')
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([])
  const [snapBusy, setSnapBusy] = useState(false)

  useEffect(() => {
    let alive = true
    listSnapshots(docId)
      .then((list) => {
        if (alive) setSnapshots(list)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [docId])

  if (!page) return null

  const gradient = page.gradient
  const animated = page.nodes.some((node) => node.animation && node.visible)

  async function handleSaveSnapshot() {
    setSnapBusy(true)
    try {
      const current = useEditorStore.getState().doc
      await saveSnapshot(current)
      setSnapshots(await listSnapshots(current.id))
    } catch {
      window.alert('No se pudo guardar la versión. Probá de nuevo.')
    } finally {
      setSnapBusy(false)
    }
  }

  async function handleRestoreSnapshot(snapshot: SnapshotSummary) {
    const when = new Date(snapshot.createdAt).toLocaleString('es-AR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
    if (!window.confirm(`¿Volver a la versión del ${when}? Lo que no guardaste se pierde.`)) return
    try {
      const doc = await loadSnapshot(snapshot.key)
      if (doc) init(doc)
    } catch {
      window.alert('No se pudo restaurar esa versión.')
    }
  }

  async function handleDeleteSnapshot(snapshot: SnapshotSummary) {
    setSnapshots((current) => current.filter((item) => item.key !== snapshot.key))
    try {
      await deleteSnapshot(snapshot.key)
    } catch {
      setSnapshots(await listSnapshots(docId).catch(() => []))
    }
  }

  async function handleSaveTemplate() {
    const current = useEditorStore.getState().doc
    const name = window.prompt('Nombre de tu plantilla:', current.name)?.trim()
    if (!name) return
    const categoryRaw = window
      .prompt(`Categoría (${TEMPLATE_CATEGORIES.join(', ')}):`, 'Promos')
      ?.trim()
    const category =
      TEMPLATE_CATEGORIES.find((item) => item.toLowerCase() === categoryRaw?.toLowerCase()) ??
      'Promos'
    try {
      await saveCustomTemplate({
        id: createId('ct'),
        name: name.slice(0, 120),
        category,
        doc: { ...structuredClone(current), id: createId('d') },
      })
      window.alert('Plantilla guardada. La encontrás en la galería de Plantillas.')
    } catch {
      window.alert('No se pudo guardar la plantilla. Probá de nuevo.')
    }
  }

  return (
    <div className="space-y-5">
      <section>
        <SectionTitle>Página</SectionTitle>
        <p className="text-xs text-violet-800">
          {page.width} × {page.height} px
        </p>
        <p className="mt-1 text-[10px] text-[#9b8ab0]">
          {page.nodes.length} {page.nodes.length === 1 ? 'elemento' : 'elementos'}
        </p>
        <div className="mt-3">
          <label className="mb-1 block text-xs text-violet-800" htmlFor="page-size-select">
            Cambiar tamaño del diseño
          </label>
          <select
            id="page-size-select"
            value={PRESETS.find((preset) => preset.width === page.width && preset.height === page.height)?.id ?? ''}
            onChange={(event) => {
              const preset = PRESETS.find((item) => item.id === event.target.value)
              if (preset) setPageSize(preset.width, preset.height)
            }}
            className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
          >
            <option value="">Tamaño actual</option>
            {PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label} · {preset.hint}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[10px] text-[#9b8ab0]">
            Los elementos se reescalan al nuevo tamaño. Se puede deshacer.
          </p>
        </div>
      </section>

      <section className="space-y-2 border-t border-line pt-3">
        <SectionTitle>Reemplazar texto</SectionTitle>
        <input
          value={findText}
          onChange={(event) => setFindText(event.target.value)}
          placeholder="Texto a buscar"
          aria-label="Texto a buscar"
          className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
        />
        <input
          value={replaceWith}
          onChange={(event) => setReplaceWith(event.target.value)}
          placeholder="Texto nuevo"
          aria-label="Texto nuevo"
          className="w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-violet-950 focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          disabled={!findText}
          onClick={() => replaceText(findText, replaceWith)}
          className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Reemplazar en todo el diseño
        </button>
        <p className="text-[10px] leading-relaxed text-[#9b8ab0]">
          Cambia todas las apariciones en los textos. Se puede deshacer.
        </p>
      </section>

      <section className="space-y-2 border-t border-line pt-3">
        <SectionTitle>Versiones guardadas</SectionTitle>
        <button
          type="button"
          disabled={snapBusy}
          onClick={() => void handleSaveSnapshot()}
          className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {snapBusy ? 'Guardando versión…' : 'Guardar versión ahora'}
        </button>
        {snapshots.length === 0 ? (
          <p className="text-[11px] leading-relaxed text-[#7d6b91]">
            Todavía no hay versiones. Guardá una antes de tocar algo importante.
          </p>
        ) : (
          <div className="space-y-1.5">
            {snapshots.map((snapshot) => (
              <div
                key={snapshot.key}
                className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs text-violet-950">{snapshot.name}</div>
                  <div className="text-[10px] text-[#7d6b91]">
                    {new Date(snapshot.createdAt).toLocaleString('es-AR', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · {snapshot.width} × {snapshot.height}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRestoreSnapshot(snapshot)}
                  className="shrink-0 rounded-md px-1.5 py-1 text-[11px] font-medium text-accent transition hover:bg-accent/15"
                >
                  Restaurar
                </button>
                <IconButton
                  label="Borrar versión"
                  onClick={() => void handleDeleteSnapshot(snapshot)}
                >
                  <Trash2 size={13} />
                </IconButton>
              </div>
            ))}
          </div>
        )}
        <p className="text-[10px] leading-relaxed text-[#9b8ab0]">
          Se guardan las últimas 8 versiones de este diseño, en este dispositivo.
        </p>
      </section>

      <section className="space-y-2 border-t border-line pt-3">
        <SectionTitle>Mis plantillas</SectionTitle>
        <button
          type="button"
          onClick={() => void handleSaveTemplate()}
          className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950"
        >
          Guardar diseño como plantilla
        </button>
        <p className="text-[10px] leading-relaxed text-[#9b8ab0]">
          Aparece en la galería de Plantillas, lista para reusar cuantas veces quieras.
        </p>
      </section>

      <section className="space-y-2">
        <ColorField
          label="Fondo"
          value={page.background}
          onChange={(background) => setBackground(background, gradient ?? null)}
        />

        <button
          type="button"
          onClick={() => {
            if (gradient) {
              setBackground(page.background)
            } else {
              setBackground(page.background, {
                from: page.background,
                to: '#7c5cff',
                angle: 135,
              })
            }
          }}
          className={`h-8 w-full rounded-lg border px-2.5 text-xs transition ${
            gradient
              ? 'border-accent/60 bg-accent/25 text-violet-950'
              : 'border-line bg-surface-2 text-violet-800 hover:text-violet-950'
          }`}
        >
          {gradient ? 'Quitar degradado' : 'Agregar degradado'}
        </button>
      </section>

      {gradient && (
        <section className="space-y-3 border-t border-line pt-3">
          <SectionTitle>Degradado</SectionTitle>
          <ColorField
            label="Desde"
            value={gradient.from}
            onChange={(from) => setBackground(page.background, { ...gradient, from })}
          />
          <ColorField
            label="Hasta"
            value={gradient.to}
            onChange={(to) => setBackground(page.background, { ...gradient, to })}
          />
          <SliderField
            label="Ángulo"
            value={gradient.angle}
            min={0}
            max={360}
            step={1}
            format={(value) => `${value}°`}
            onChange={(angle) => setBackground(page.background, { ...gradient, angle })}
          />
          <div className="flex flex-wrap gap-1.5">
            {GRADIENT_PRESETS.map((preset) => {
              const active =
                gradient.from === preset.from &&
                gradient.to === preset.to &&
                gradient.angle === preset.angle
              return (
                <button
                  key={preset.label}
                  type="button"
                  title={preset.label}
                  aria-label={`Degradado ${preset.label}`}
                  onClick={() => {
                    const { label: _label, ...next } = preset
                    setBackground(page.background, next)
                  }}
                  className={`h-7 rounded-md border transition hover:scale-105 ${
                    active ? 'border-white/70' : 'border-white/15'
                  }`}
                  style={{
                    width: 38,
                    background: `linear-gradient(${preset.angle}deg, ${preset.from}, ${preset.to})`,
                  }}
                />
              )
            })}
          </div>
        </section>
      )}

      {onPreview && animated && (
        <button
          type="button"
          onClick={onPreview}
          className="h-8 w-full rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-violet-800 transition hover:border-accent/60 hover:text-violet-950"
        >
          Reproducir animaciones
        </button>
      )}

      <p className="text-[11px] leading-relaxed text-[#7d6b91]">
        Seleccioná un elemento para editar sus propiedades.
      </p>
    </div>
  )
}
