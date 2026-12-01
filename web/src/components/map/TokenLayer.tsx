// Camada de tokens (ADR 0020): personagens (foto), monstros e marcadores.
// Vai dentro do <MapStage> como "children" — desenha em coordenadas da imagem.
//
// No controle do mestre (editable) os tokens arrastam e encaixam no grid,
// mostrando a régua (linha + distância) durante o arraste. Na mesa, a régua
// aparece pelos "fantasmas" que chegam pelo WebSocket.

import type Konva from 'konva'
import { useState } from 'react'
import { Circle, Group, Image as KImage, Layer, Line, Text } from 'react-konva'

import type { Cell, Token } from '../../api/types'
import { cellCenter, cellOrigin, distanceLabel, sameCell, snapCell } from './geometry'
import { useHTMLImage } from './useImage'
import type { Grid } from './view'

type Props = {
  tokens: Token[]
  grid: Grid
  feetPerCell: number
  diagonal: '5e' | 'alt'
  editable?: boolean
  selectedId?: string | null
  onSelect?: (t: Token) => void
  onMove?: (t: Token, to: Cell) => void // soltou num quadrado diferente
  onDragCell?: (t: Token, to: Cell | null) => void // quadrado atual durante o arraste (null = acabou)
  ghosts?: Record<string, Cell> // arrastes de outra tela (mesa vendo o mestre arrastar)
}

export function TokenLayer({ tokens, grid, feetPerCell, diagonal, editable, selectedId, onSelect, onMove, onDragCell, ghosts }: Props) {
  // arraste local: de onde saiu e em que quadrado está agora
  const [drag, setDrag] = useState<{ id: string; to: Cell } | null>(null)

  // Monstros grandes por baixo, para não esconderem os pequenos.
  const ordered = [...tokens].sort((a, b) => b.size - a.size)

  return (
    <Layer>
      {ordered.map((t) => {
        const to = drag?.id === t.id ? drag.to : ghosts?.[t.id]
        return to && !sameCell(to, t) ? <Ruler key={'r' + t.id} t={t} to={to} grid={grid} feetPerCell={feetPerCell} diagonal={diagonal} /> : null
      })}
      {ordered.map((t) => {
        const ghost = ghosts?.[t.id]
        return (
          <TokenNode key={t.id} t={t} grid={grid} draggable={editable} selected={selectedId === t.id}
            at={ghost ?? t}
            onClick={() => onSelect?.(t)}
            onDragMove={(node) => {
              const c = snapCell(grid, node.position())
              if (!drag || drag.id !== t.id || !sameCell(drag.to, c)) {
                setDrag({ id: t.id, to: c })
                onDragCell?.(t, c) // só quando muda de quadrado: poucas mensagens
              }
            }}
            onDragEnd={(node) => {
              const c = snapCell(grid, node.position())
              node.position(cellOrigin(grid, c)) // encaixa no grid
              setDrag(null)
              onDragCell?.(t, null)
              if (!sameCell(c, t)) onMove?.(t, c)
            }} />
        )
      })}
    </Layer>
  )
}

type NodeProps = {
  t: Token
  at: Cell
  grid: Grid
  draggable?: boolean
  selected: boolean
  onClick: () => void
  onDragMove: (node: Konva.Group) => void
  onDragEnd: (node: Konva.Group) => void
}

const COLORS: Record<Token['kind'], string> = { character: '#2f6fb5', monster: '#a33a2c', marker: '#b5892f' }

function TokenNode({ t, at, grid, draggable, selected, onClick, onDragMove, onDragEnd }: NodeProps) {
  const img = useHTMLImage(t.photoUrl)
  const d = grid.size * t.size
  const r = d / 2 - Math.max(2, grid.size * 0.06)
  const pos = cellOrigin(grid, at)

  return (
    <Group x={pos.x} y={pos.y} draggable={draggable} opacity={t.hidden ? 0.5 : 1}
      onClick={(e) => { e.cancelBubble = true; onClick() }}
      onTap={(e) => { e.cancelBubble = true; onClick() }}
      onDragMove={(e) => onDragMove(e.currentTarget as Konva.Group)}
      onDragEnd={(e) => onDragEnd(e.currentTarget as Konva.Group)}
      onMouseEnter={(e) => draggable && setCursor(e, 'grab')}
      onMouseLeave={(e) => setCursor(e, '')}>
      {/* círculo de fundo + borda (amarela quando selecionado) */}
      <Circle x={d / 2} y={d / 2} radius={r} fill={COLORS[t.kind]}
        stroke={selected ? '#ffd54a' : '#111'} strokeWidth={selected ? 4 : 2}
        dash={t.hidden ? [6, 4] : undefined} shadowBlur={6} shadowOpacity={0.6} />
      {img ? (
        // foto recortada em círculo
        <Group clipFunc={(ctx) => ctx.arc(d / 2, d / 2, r - 2, 0, Math.PI * 2)}>
          <KImage image={img} {...cover(img, d / 2 - r, d / 2 - r, r * 2)} />
        </Group>
      ) : (
        <Text text={initials(t.label)} width={d} height={d} align="center" verticalAlign="middle"
          fontSize={r * 0.8} fontStyle="bold" fill="#fff" listening={false} />
      )}
      {/* nome embaixo */}
      <Text text={t.label} y={d - 2} width={Math.max(d, grid.size * 2)} x={Math.min(0, (d - grid.size * 2) / 2)}
        align="center" fontSize={Math.max(10, grid.size * 0.2)} fill="#fff"
        shadowColor="#000" shadowBlur={3} shadowOpacity={1} listening={false} />
    </Group>
  )
}

// Régua: linha do quadrado de origem até o atual, com a distância no fim.
function Ruler({ t, to, grid, feetPerCell, diagonal }: { t: Token; to: Cell; grid: Grid; feetPerCell: number; diagonal: '5e' | 'alt' }) {
  const a = cellCenter(grid, t, t.size)
  const b = cellCenter(grid, to, t.size)
  const label = distanceLabel(t, to, diagonal, feetPerCell)
  const fs = Math.max(12, grid.size * 0.3)
  return (
    <Group listening={false}>
      <Line points={[a.x, a.y, b.x, b.y]} stroke="#ffd54a" strokeWidth={Math.max(2, grid.size * 0.06)} dash={[grid.size * 0.2, grid.size * 0.12]} lineCap="round" />
      <Circle x={a.x} y={a.y} radius={grid.size * 0.12} fill="#ffd54a" />
      <Text text={label} x={b.x + grid.size * 0.4} y={b.y - fs * 1.6} fontSize={fs} fontStyle="bold" fill="#ffd54a"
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
function cover(img: HTMLImageElement, x: number, y: number, size: number) {
  const s = Math.max(size / img.width, size / img.height)
  const w = img.width * s
  const h = img.height * s
  return { x: x + (size - w) / 2, y: y + (size - h) / 2, width: w, height: h }
}

function setCursor(e: Konva.KonvaEventObject<MouseEvent>, c: string) {
  const el = e.target.getStage()?.container()
  if (el) el.style.cursor = c
}
