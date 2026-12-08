// Contas do grid (ADR 0020). Tudo em coordenadas da IMAGEM (px), que é o
// espaço onde o Konva desenha (o zoom é aplicado no Stage inteiro).

import type { Cell } from '../../api/types'
import type { Grid } from './view'

// Canto superior esquerdo de um quadrado.
export const cellOrigin = (g: Grid, c: Cell) => ({ x: g.offsetX + c.col * g.size, y: g.offsetY + c.row * g.size })

// Centro de um token que ocupa `size` quadrados a partir de `c`.
export const cellCenter = (g: Grid, c: Cell, size = 1) => {
  const o = cellOrigin(g, c)
  return { x: o.x + (g.size * size) / 2, y: o.y + (g.size * size) / 2 }
}

// Em que quadrado cai um ponto.
export const cellAt = (g: Grid, p: { x: number; y: number }): Cell => ({
  col: Math.floor((p.x - g.offsetX) / g.size),
  row: Math.floor((p.y - g.offsetY) / g.size),
})

// Encaixe: o canto do token arrastado vai para o quadrado mais próximo.
export const snapCell = (g: Grid, topLeft: { x: number; y: number }): Cell => ({
  col: Math.round((topLeft.x - g.offsetX) / g.size),
  row: Math.round((topLeft.y - g.offsetY) / g.size),
})

export const sameCell = (a: Cell, b: Cell) => a.col === b.col && a.row === b.row

// Distância em QUADRADOS entre dois quadrados, pela regra do mapa:
//   '5e'  → toda diagonal custa 1 (regra padrão do Livro do Jogador): max(dx, dy)
//   'alt' → diagonais alternam 1, 2, 1, 2... (5-10-5 pés): max + floor(min / 2)
// Ex.: 3 para o lado e 3 para cima → 5e: 3 quadrados; alt: 3 + 1 = 4.
export function distanceCells(a: Cell, b: Cell, diagonal: '5e' | 'alt'): number {
  const dx = Math.abs(a.col - b.col)
  const dy = Math.abs(a.row - b.row)
  const long = Math.max(dx, dy)
  const short = Math.min(dx, dy)
  return diagonal === 'alt' ? long + Math.floor(short / 2) : long
}

// Névoa: o token aparece para a mesa se algum quadrado dele está revelado
// (mesma regra do servidor — usada aqui só na "prévia da mesa" do mestre).
export function revealedSet(runs: [number, number, number][]) {
  const s = new Set<string>()
  for (const [row, c1, c2] of runs) for (let c = c1; c <= c2; c++) s.add(`${c},${row}`)
  return s
}
export function anyRevealed(s: Set<string>, at: Cell, size: number) {
  for (let dr = 0; dr < size; dr++) for (let dc = 0; dc < size; dc++) if (s.has(`${at.col + dc},${at.row + dr}`)) return true
  return false
}

// Os `n` quadrados livres mais perto de `at`, dentro do mapa (pôr o grupo de uma vez
// sem empilhar os tokens). Procura em anéis; mapa lotado devolve menos que `n`.
export function freeCells(tokens: (Cell & { size: number })[], at: Cell, n: number, cols: number, rows: number): Cell[] {
  const taken = (c: Cell) => tokens.some((t) => c.col >= t.col && c.col < t.col + t.size && c.row >= t.row && c.row < t.row + t.size)
  const out: Cell[] = []
  for (let ring = 0; ring <= Math.max(cols, rows) && out.length < n; ring++) {
    for (let row = at.row - ring; row <= at.row + ring; row++) {
      for (let col = at.col - ring; col <= at.col + ring; col++) {
        if (out.length === n || Math.max(Math.abs(row - at.row), Math.abs(col - at.col)) !== ring) continue
        if (col >= 0 && row >= 0 && col < cols && row < rows && !taken({ col, row })) out.push({ col, row })
      }
    }
  }
  return out
}

// ---------- deslocamento: limite do arraste ----------

// Quantos quadrados o deslocamento (pés) permite. null = sem limite (move livre).
export function reachCells(speedFeet: number | undefined, feetPerCell: number): number | null {
  if (!speedFeet || speedFeet <= 0 || feetPerCell <= 0) return null
  return Math.floor(speedFeet / feetPerCell)
}

// "Ímã": se `to` passa do alcance, devolve o último quadrado alcançável andando
// em linha reta de `from` rumo a `to` (na direção do arraste). Amostra a reta
// quadrado a quadrado — com a regra 5e, para exatamente a `max` quadrados.
export function clampCell(from: Cell, to: Cell, max: number, diagonal: '5e' | 'alt'): Cell {
  if (distanceCells(from, to, diagonal) <= max) return to
  const dx = to.col - from.col
  const dy = to.row - from.row
  const steps = Math.max(Math.abs(dx), Math.abs(dy))
  let best = from
  for (let i = 1; i <= steps; i++) {
    const c = { col: from.col + Math.round((dx * i) / steps), row: from.row + Math.round((dy * i) / steps) }
    if (distanceCells(from, c, diagonal) > max) break
    best = c
  }
  return best
}

// Área que o token pode ocupar: todo quadrado coberto por ele em alguma posição
// alcançável (um token Grande "varre" 2×2 a partir de cada canto possível).
// Devolve chaves "col,row" — fácil de testar vizinho para desenhar a borda.
export function reachArea(from: Cell, max: number, diagonal: '5e' | 'alt', size: number): Set<string> {
  const area = new Set<string>()
  for (let dr = -max; dr <= max; dr++) {
    for (let dc = -max; dc <= max; dc++) {
      if (distanceCells({ col: 0, row: 0 }, { col: dc, row: dr }, diagonal) > max) continue
      for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) area.add(`${from.col + dc + c},${from.row + dr + r}`)
    }
  }
  return area
}
