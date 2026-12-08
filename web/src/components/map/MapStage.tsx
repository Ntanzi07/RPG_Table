// Desenho do mapa com Konva (canvas): imagem + grid, com zoom e arraste.
// Usado em dois lugares: no controle do mestre (interativo) e na tela da
// mesa (só exibe a câmera que o mestre definiu). Tokens e névoa entram como
// camadas extras (Partes 11 e 12) pelo "children".

import type Konva from 'konva'
import { Maximize, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Image as KImage, Layer, Shape, Stage } from 'react-konva'

import { useHTMLImage } from './useImage'
import { fitView, type Grid, type View } from './view'

type Props = {
  imageUrl: string
  width: number // tamanho da imagem em px
  height: number
  grid: Grid
  view: View | null // null ou zoom 0 = "caber na tela"
  interactive?: boolean
  onViewChange?: (v: View) => void
  onMapClick?: (p: { x: number; y: number }) => void // coordenadas na imagem
  // Ferramenta ativa (ex.: retângulo da névoa): arrastar desenha em vez de mover o mapa.
  tool?: { onDown: (p: Pt) => void; onMove: (p: Pt) => void; onUp: (p: Pt) => void } | null
  className?: string
  children?: ReactNode
}

const MIN_ZOOM = 0.05
const MAX_ZOOM = 8

type Pt = { x: number; y: number }

export function MapStage({ imageUrl, width, height, grid, view, interactive, onViewChange, onMapClick, tool, className, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const size = useElementSize(box)
  const img = useHTMLImage(imageUrl)

  const v = !view || !view.zoom ? fitView(width, height, size.w, size.h) : view
  // Transformação: o ponto (cx, cy) da imagem fica no centro da tela.
  const x = size.w / 2 - v.cx * v.zoom
  const y = size.h / 2 - v.cy * v.zoom

  function onWheel(e: Konva.KonvaEventObject<WheelEvent>) {
    if (!interactive || !onViewChange) return
    e.evt.preventDefault()
    const stage = e.target.getStage()!
    const p = stage.getPointerPosition()!
    // Zoom "no ponteiro": o ponto do mapa sob o mouse continua sob o mouse.
    const mapX = (p.x - x) / v.zoom
    const mapY = (p.y - y) / v.zoom
    const zoom = clamp(v.zoom * (e.evt.deltaY < 0 ? 1.15 : 1 / 1.15), MIN_ZOOM, MAX_ZOOM)
    const nx = p.x - mapX * zoom
    const ny = p.y - mapY * zoom
    onViewChange({ cx: (size.w / 2 - nx) / zoom, cy: (size.h / 2 - ny) / zoom, zoom })
  }

  // Botões de zoom (toque não tem roda): mantém o centro.
  const zoomBy = (f: number) => onViewChange?.({ cx: v.cx, cy: v.cy, zoom: clamp(v.zoom * f, MIN_ZOOM, MAX_ZOOM) })

  function onDrag(e: Konva.KonvaEventObject<DragEvent>) {
    if (e.target !== e.target.getStage() || !onViewChange) return
    const s = e.target
    onViewChange({ cx: (size.w / 2 - s.x()) / v.zoom, cy: (size.h / 2 - s.y()) / v.zoom, zoom: v.zoom })
  }

  // posição do ponteiro em coordenadas da imagem
  function toMap(e: Konva.KonvaEventObject<Event>): Pt {
    const p = e.target.getStage()!.getPointerPosition()!
    return { x: (p.x - x) / v.zoom, y: (p.y - y) / v.zoom }
  }

  function onClick(e: Konva.KonvaEventObject<Event>) {
    if (!onMapClick || tool) return
    onMapClick(toMap(e))
  }

  return (
    <div ref={box} className={className ?? 'map-box'}>
      {size.w > 0 && (
        <Stage width={size.w} height={size.h} x={x} y={y} scaleX={v.zoom} scaleY={v.zoom}
          draggable={interactive && !tool} onDragMove={onDrag} onWheel={onWheel} onClick={onClick} onTap={onClick}
          onMouseDown={(e) => tool && e.evt.button === 0 && tool.onDown(toMap(e))}
          onMouseMove={(e) => tool?.onMove(toMap(e))}
          onMouseUp={(e) => tool?.onUp(toMap(e))}
          onTouchStart={(e) => tool?.onDown(toMap(e))}
          onTouchMove={(e) => tool?.onMove(toMap(e))}
          onTouchEnd={(e) => tool?.onUp(toMap(e))}
          style={tool ? { cursor: 'crosshair' } : undefined}>
          <Layer listening={false}>
            {img && <KImage image={img} width={width} height={height} />}
            {grid.show && <GridShape grid={grid} width={width} height={height} />}
          </Layer>
          {children}
        </Stage>
      )}
      {interactive && (
        <div className="map-zoom" role="group" aria-label="Zoom do mapa">
          <button type="button" className="icon" aria-label="Aproximar" title="Aproximar" onClick={() => zoomBy(1.4)}><Plus size={16} aria-hidden /></button>
          <button type="button" className="icon" aria-label="Afastar" title="Afastar" onClick={() => zoomBy(1 / 1.4)}><Minus size={16} aria-hidden /></button>
          <button type="button" className="icon" aria-label="Mapa inteiro" title="Mapa inteiro"
            onClick={() => onViewChange?.({ cx: width / 2, cy: height / 2, zoom: 0 })}><Maximize size={16} aria-hidden /></button>
        </div>
      )}
    </div>
  )
}

// Grid desenhado num único Shape (milhares de Line seriam lentos).
// strokeScaleEnabled=false: a linha fica fina em qualquer zoom.
function GridShape({ grid, width, height }: { grid: Grid; width: number; height: number }) {
  return (
    <Shape
      stroke="rgba(255,255,255,0.45)"
      strokeWidth={1}
      strokeScaleEnabled={false}
      sceneFunc={(ctx, shape) => {
        ctx.beginPath()
        for (let gx = grid.offsetX; gx <= width; gx += grid.size) {
          ctx.moveTo(gx, 0)
          ctx.lineTo(gx, height)
        }
        for (let gy = grid.offsetY; gy <= height; gy += grid.size) {
          ctx.moveTo(0, gy)
          ctx.lineTo(width, gy)
        }
        ctx.strokeShape(shape)
      }}
    />
  )
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

// Tamanho do container (o canvas precisa de largura/altura em px).
function useElementSize(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}
