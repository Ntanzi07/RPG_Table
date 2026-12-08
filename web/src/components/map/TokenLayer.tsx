// Camada de tokens (ADR 0020): personagens (foto), monstros e marcadores.
// Vai dentro do <MapStage> como "children" — desenha em coordenadas da imagem.
//
// No controle do mestre (editable) os tokens arrastam e encaixam no grid,
// mostrando a régua (linha + distância) durante o arraste. Na mesa, a régua
// aparece pelos "fantasmas" que chegam pelo WebSocket.
//
// Deslocamento (ADR 0018, 2026-12-03): token com `speed` mostra a área que
// alcança ao começar o arraste e "gruda" na borda dela (ímã). Alt (ou
// `limit=false`, para quem usa toque) solta o limite: o mestre manda.

import type Konva from 'konva'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Circle, Group, Image as KImage, Layer, Line, Shape, Text } from 'react-konva'

import type { Cell, ImageFocus, Token } from '../../api/types'
import { cropFrame, cropOf } from '../../lib/crop'
import { cellCenter, cellOrigin, clampCell, distanceCells, reachArea, reachCells, sameCell, snapCell } from './geometry'
import { useHTMLImage } from './useImage'
import type { Grid } from './view'

type Props = {
  tokens: Token[]
  grid: Grid
  feetPerCell: number
  diagonal: '5e' | 'alt'
  editable?: boolean
  inert?: boolean // ferramenta ativa: o clique passa pelos tokens e vai para o mapa
  limit?: boolean // respeitar o deslocamento ao arrastar (padrão: sim; Alt solta)
  selectedId?: string | null
  turnId?: string | null // de quem é a vez no combate: aro branco
  onSelect?: (t: Token) => void
  onMove?: (t: Token, to: Cell) => void // soltou num quadrado diferente
  onDragCell?: (t: Token, to: Cell | null) => void // quadrado atual durante o arraste (null = acabou)
  ghosts?: Record<string, Cell> // arrastes de outra tela (mesa vendo o mestre arrastar)
}

// Arraste em andamento: quadrado onde o token fica se soltar agora.
type Drag = { id: string; to: Cell; free: boolean }

export function TokenLayer({ tokens, grid, feetPerCell, diagonal, editable, inert, limit = true, selectedId, turnId, onSelect, onMove, onDragCell, ghosts }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null)
  // O que o teclado precisa para refazer a conta sem o ponteiro se mexer
  // (apertar/soltar Alt no meio do arraste): token, nó e quadrado sob o ponteiro.
  const live = useRef<{ t: Token; node: Konva.Group; raw: Cell } | null>(null)
  const alt = useRef(false)
  const sent = useRef<Cell | null>(null) // último quadrado enviado à mesa

  // Decide onde o token fica: livre (Alt / sem limite / sem deslocamento) ou
  // preso no último quadrado alcançável. Preso → o nó é reposicionado na borda;
  // no próximo movimento o Konva o leva de volta ao ponteiro e a conta se repete.
  function follow(t: Token, node: Konva.Group, raw: Cell) {
    const max = reachCells(t.speed, feetPerCell)
    const free = !limit || alt.current || max === null
    const to = free ? raw : clampCell(t, raw, max, diagonal)
    if (!sameCell(to, raw)) node.position(cellOrigin(grid, to))
    live.current = { t, node, raw }
    setDrag((d) => (d && d.id === t.id && sameCell(d.to, to) && d.free === free ? d : { id: t.id, to, free }))
    if (!sent.current || !sameCell(sent.current, to)) {
      sent.current = to
      onDragCell?.(t, to) // só quando muda de quadrado: poucas mensagens
    }
    return to
  }

  // Alt pode mudar com o token parado: refaz a conta na hora.
  useEffect(() => {
    if (!editable) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Alt' || alt.current === (e.type === 'keydown')) return
      alt.current = e.type === 'keydown'
      const l = live.current
      if (!l) return
      e.preventDefault() // no meio do arraste, o Alt não abre o menu do navegador
      l.node.position(cellOrigin(grid, l.raw))
      follow(l.t, l.node, l.raw)
      l.node.getLayer()?.batchDraw()
    }
    const reset = () => { alt.current = false }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', reset)
    }
  })

  // Monstros grandes por baixo, para não esconderem os pequenos.
  const ordered = [...tokens].sort((a, b) => b.size - a.size)
  const dragging = drag ? tokens.find((t) => t.id === drag.id) : undefined
  const dragMax = dragging ? reachCells(dragging.speed, feetPerCell) : null

  return (
    <Layer listening={!inert}>
      {dragging && dragMax !== null && (
        <Reach from={dragging} size={dragging.size} max={dragMax} diagonal={diagonal} grid={grid} free={drag!.free} />
      )}
      {ordered.map((t) => {
        const to = drag?.id === t.id ? drag.to : ghosts?.[t.id]
        const limitFt = drag?.id === t.id && dragMax !== null ? dragMax * feetPerCell : undefined
        return to && !sameCell(to, t)
          ? <Ruler key={'r' + t.id} t={t} to={to} grid={grid} feetPerCell={feetPerCell} diagonal={diagonal} limitFt={limitFt} />
          : null
      })}
      {ordered.map((t) => {
        const ghost = ghosts?.[t.id]
        return (
          <TokenNode key={t.id} t={t} grid={grid} draggable={editable} selected={selectedId === t.id} turn={turnId === t.id}
            at={ghost ?? t}
            onClick={() => onSelect?.(t)}
            onDragStart={(node, e) => {
              alt.current = e.altKey
              sent.current = null
              follow(t, node, t) // já mostra o alcance antes de mexer
            }}
            onDragMove={(node, e) => {
              alt.current = e.altKey
              follow(t, node, snapCell(grid, node.position()))
            }}
            onDragEnd={(node, e) => {
              alt.current = e.altKey
              const raw = live.current?.t.id === t.id ? snapCell(grid, node.position()) : t
              const c = follow(t, node, raw)
              node.position(cellOrigin(grid, c)) // encaixa no grid
              live.current = null
              sent.current = null
              setDrag(null)
              onDragCell?.(t, null)
              if (!sameCell(c, t)) onMove?.(t, c)
            }} />
        )
      })}
    </Layer>
  )
}

// Área alcançável a partir de onde o token estava: quadrados pintados de leve
// e a borda contornada. Com Alt (livre) fica tracejada — continua visível para
// o mestre ver quanto andou.
function Reach({ from, size, max, diagonal, grid, free }: { from: Cell; size: number; max: number; diagonal: '5e' | 'alt'; grid: Grid; free: boolean }) {
  const area = useMemo(() => reachArea(from, max, diagonal, size), [from, max, diagonal, size])
  const cells = useMemo(() => [...area].map((k) => k.split(',').map(Number) as [number, number]), [area])
  const color = '#0090FF' // --status-info
  return (
    <Group listening={false}>
      <Shape fill={color} opacity={free ? 0.08 : 0.16}
        sceneFunc={(ctx, shape) => {
          ctx.beginPath()
          for (const [c, r] of cells) ctx.rect(grid.offsetX + c * grid.size, grid.offsetY + r * grid.size, grid.size, grid.size)
          ctx.fillShape(shape)
        }} />
      <Shape stroke={color} strokeWidth={2} strokeScaleEnabled={false} dash={free ? [8, 6] : undefined}
        sceneFunc={(ctx, shape) => {
          // borda = lado de um quadrado da área cujo vizinho está fora dela
          ctx.beginPath()
          for (const [c, r] of cells) {
            const x = grid.offsetX + c * grid.size
            const y = grid.offsetY + r * grid.size
            const s = grid.size
            if (!area.has(`${c},${r - 1}`)) { ctx.moveTo(x, y); ctx.lineTo(x + s, y) }
            if (!area.has(`${c},${r + 1}`)) { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s) }
            if (!area.has(`${c - 1},${r}`)) { ctx.moveTo(x, y); ctx.lineTo(x, y + s) }
            if (!area.has(`${c + 1},${r}`)) { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s) }
          }
          ctx.strokeShape(shape)
        }} />
    </Group>
  )
}

type NodeProps = {
  t: Token
  at: Cell
  grid: Grid
  draggable?: boolean
  selected: boolean
  turn: boolean
  onClick: () => void
  onDragStart: (node: Konva.Group, e: PointerKeys) => void
  onDragMove: (node: Konva.Group, e: PointerKeys) => void
  onDragEnd: (node: Konva.Group, e: PointerKeys) => void
}
type PointerKeys = { altKey: boolean }

const COLORS: Record<Token['kind'], string> = { character: '#2f6fb5', monster: '#a33a2c', marker: '#b5892f' }

function TokenNode({ t, at, grid, draggable, selected, turn, onClick, onDragStart, onDragMove, onDragEnd }: NodeProps) {
  const img = useHTMLImage(t.photoUrl)
  const d = grid.size * t.size
  const r = d / 2 - Math.max(2, grid.size * 0.06)
  const pos = cellOrigin(grid, at)

  return (
    <Group x={pos.x} y={pos.y} draggable={draggable} opacity={t.hidden || t.down ? 0.5 : 1}
      onClick={(e) => { e.cancelBubble = true; onClick() }}
      onTap={(e) => { e.cancelBubble = true; onClick() }}
      onDragStart={(e) => onDragStart(e.currentTarget as Konva.Group, keys(e.evt))}
      onDragMove={(e) => onDragMove(e.currentTarget as Konva.Group, keys(e.evt))}
      onDragEnd={(e) => onDragEnd(e.currentTarget as Konva.Group, keys(e.evt))}
      onMouseEnter={(e) => draggable && setCursor(e, 'grab')}
      onMouseLeave={(e) => setCursor(e, '')}>
      {turn && <Circle x={d / 2} y={d / 2} radius={d / 2 + grid.size * 0.04} stroke="#fff" strokeWidth={Math.max(3, grid.size * 0.07)} listening={false} />}
      {/* círculo de fundo + borda (amarela quando selecionado) */}
      <Circle x={d / 2} y={d / 2} radius={r} fill={COLORS[t.kind]}
        stroke={selected ? '#ffd54a' : '#111'} strokeWidth={selected ? 4 : 2}
        dash={t.hidden ? [6, 4] : undefined} shadowBlur={6} shadowOpacity={0.6} />
      {img ? (
        // foto recortada em círculo
        <Group clipFunc={(ctx) => ctx.arc(d / 2, d / 2, r - 2, 0, Math.PI * 2)}>
          <KImage image={img} {...cover(img, cropOf(t.photoCrop, 'square'), d / 2 - r, d / 2 - r, r * 2)} />
        </Group>
      ) : (
        <Text text={initials(t.label)} width={d} height={d} align="center" verticalAlign="middle"
          fontSize={r * 0.8} fontStyle="bold" fill="#fff" listening={false} />
      )}
      {/* monstro com 0 PV: X por cima */}
      {t.down && [[0.25, 0.25, 0.75, 0.75], [0.75, 0.25, 0.25, 0.75]].map((p, i) => (
        <Line key={i} points={p.map((v) => v * d)} stroke="#fff" strokeWidth={d * 0.08} lineCap="round" listening={false} />
      ))}
      {/* nome embaixo */}
      <Text text={t.label} y={d - 2} width={Math.max(d, grid.size * 2)} x={Math.min(0, (d - grid.size * 2) / 2)}
        align="center" fontSize={Math.max(10, grid.size * 0.2)} fill="#fff"
        shadowColor="#000" shadowBlur={3} shadowOpacity={1} listening={false} />
    </Group>
  )
}

// Régua: linha do quadrado de origem até o atual, com a distância no fim.
// Com limite (arraste local de quem tem deslocamento): "25/30 pés"; passou do
// limite (Alt) → vermelho e "além do deslocamento" (texto, não só cor).
function Ruler({ t, to, grid, feetPerCell, diagonal, limitFt }: { t: Token; to: Cell; grid: Grid; feetPerCell: number; diagonal: '5e' | 'alt'; limitFt?: number }) {
  const a = cellCenter(grid, t, t.size)
  const b = cellCenter(grid, to, t.size)
  const ft = distanceCells(t, to, diagonal) * feetPerCell
  const over = limitFt !== undefined && ft > limitFt
  const m = (ft * 0.3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const label = limitFt === undefined
    ? `${ft} pés · ${m} m`
    : `${ft}/${limitFt} pés · ${m} m${over ? '\n⚠ além do deslocamento' : ''}`
  const color = over ? '#E5484D' : '#ffd54a' // --status-danger
  const fs = Math.max(12, grid.size * 0.3)
  return (
    <Group listening={false}>
      <Line points={[a.x, a.y, b.x, b.y]} stroke={color} strokeWidth={Math.max(2, grid.size * 0.06)} dash={[grid.size * 0.2, grid.size * 0.12]} lineCap="round" />
      <Circle x={a.x} y={a.y} radius={grid.size * 0.12} fill={color} />
      <Text text={label} x={b.x + grid.size * 0.4} y={b.y - fs * 1.6} fontSize={fs} fontStyle="bold" fill={color}
        padding={4} shadowColor="#000" shadowBlur={4} shadowOpacity={1} />
    </Group>
  )
}

function initials(label: string) {
  const words = label.replace(/\d+$/, '').trim().split(/\s+/)
  const num = label.match(/\d+$/)?.[0] ?? ''
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase() + num
}

// Ajuste tipo "object-fit: cover" para a foto preencher o círculo.
function cover(img: HTMLImageElement, focus: ImageFocus, x: number, y: number, size: number) {
  const f = cropFrame(focus, 'square', img.width / img.height)
  const w = size / f.w
  const h = size / f.h
  return { x: x - f.left * w, y: y - f.top * h, width: w, height: h }
}

function setCursor(e: Konva.KonvaEventObject<MouseEvent>, c: string) {
  const el = e.target.getStage()?.container()
  if (el) el.style.cursor = c
}

// Mouse/caneta têm altKey; toque não (no toque, o "livre" é a caixa do painel).
function keys(e: Event): PointerKeys {
  return { altKey: 'altKey' in e && Boolean((e as MouseEvent).altKey) }
}
