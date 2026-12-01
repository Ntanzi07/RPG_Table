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

export function distanceLabel(a: Cell, b: Cell, diagonal: '5e' | 'alt', feetPerCell: number) {
  const n = distanceCells(a, b, diagonal)
  const ft = n * feetPerCell
  return `${ft} pés · ${(ft * 0.3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m`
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
