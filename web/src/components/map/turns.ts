import type { Token } from '../../api/types'

// Ordem dos turnos: a mesma regra do servidor (turnOrder em combat.go). Maior
// iniciativa primeiro; no empate, herói antes de monstro e depois quem entrou antes.
export function turnOrder(tokens: Token[]): Token[] {
  const hero = (t: Token) => Number(t.kind === 'character')
  return tokens.filter((t) => t.initiative !== undefined)
    .sort((a, b) => b.initiative! - a.initiative! || hero(b) - hero(a))
}
