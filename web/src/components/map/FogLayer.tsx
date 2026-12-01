// Névoa de guerra (ADR 0021). Desenha o mapa inteiro coberto e "fura" os
// quadrados revelados — um único Shape com a regra de preenchimento
// "evenodd": área dentro de 2 retângulos (mapa + faixa revelada) fica vazia.
//
// Na mesa: preto opaco com borda suave (sombra). Para o mestre: escuro
// semitransparente, para ele enxergar o que está por baixo.

import { Group, Layer, Rect, Shape } from 'react-konva'

import type { FogRect, FogRun } from '../../api/types'
import type { Grid } from './view'

type Props = {
  fog: FogRun[]
  grid: Grid
  width: number // imagem
  height: number
  mode: 'table' | 'master'
  preview?: { rect: FogRect; reveal: boolean } | null // retângulo sendo arrastado pelo mestre
}

export function FogLayer({ fog, grid, width, height, mode, preview }: Props) {
  const table = mode === 'table'
  return (
    <Layer listening={false}>
      <Shape
        sceneFunc={(ctx) => {
          const c = ctx._context // canvas "cru": o Konva não expõe fill('evenodd')
          c.save()
          c.beginPath()
          c.rect(0, 0, width, height)
          for (const [row, c1, c2] of fog) {
            // recorta a faixa aos limites da imagem (o quadrado -1 começa antes do 0)
            const x1 = Math.max(0, grid.offsetX + c1 * grid.size)
            const x2 = Math.min(width, grid.offsetX + (c2 + 1) * grid.size)
            const y1 = Math.max(0, grid.offsetY + row * grid.size)
            const y2 = Math.min(height, grid.offsetY + (row + 1) * grid.size)
            if (x2 > x1 && y2 > y1) c.rect(x1, y1, x2 - x1, y2 - y1)
          }
          c.fillStyle = table ? '#000' : 'rgba(10, 10, 30, 0.55)'
          if (table) {
            // a sombra "vaza" para dentro da área revelada: borda suave
            c.shadowColor = '#000'
            c.shadowBlur = grid.size * 0.5
          }
          c.fill('evenodd')
          c.restore()
        }}
      />
      {preview && <PreviewRect {...preview} grid={grid} />}
    </Layer>
  )
}

function PreviewRect({ rect, reveal, grid }: { rect: FogRect; reveal: boolean; grid: Grid }) {
  const c1 = Math.min(rect.c1, rect.c2), c2 = Math.max(rect.c1, rect.c2)
  const r1 = Math.min(rect.r1, rect.r2), r2 = Math.max(rect.r1, rect.r2)
  const color = reveal ? '#ffd54a' : '#7aa7ff'
  return (
    <Group>
      <Rect x={grid.offsetX + c1 * grid.size} y={grid.offsetY + r1 * grid.size}
        width={(c2 - c1 + 1) * grid.size} height={(r2 - r1 + 1) * grid.size}
        stroke={color} strokeWidth={3} strokeScaleEnabled={false} dash={[10, 6]}
        fill={reveal ? 'rgba(255, 213, 74, 0.15)' : 'rgba(10, 10, 30, 0.35)'} />
    </Group>
  )
}
