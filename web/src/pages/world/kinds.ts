import type { WorldKind } from '../../api/types'

// Tipos de entrada do Mundo e o MODELO de seções de cada um (ADR 0023).
// Os modelos são só esqueletos para preencher — a lore é do mestre.

export const KINDS: { kind: WorldKind; icon: string; label: string; plural: string }[] = [
  { kind: 'place', icon: '🗺', label: 'Lugar', plural: 'Lugares' },
  { kind: 'faction', icon: '⚔', label: 'Facção', plural: 'Facções' },
  { kind: 'npc', icon: '🧙', label: 'Personagem', plural: 'Personagens' },
  { kind: 'event', icon: '📜', label: 'Evento', plural: 'Eventos' },
  { kind: 'lore', icon: '📖', label: 'Lore', plural: 'Lore' },
]
export const kindInfo = (k: WorldKind) => KINDS.find((x) => x.kind === k)!

export const TEMPLATES: Record<WorldKind, string> = {
  place: `## Como é
(o que se vê, ouve e cheira ao chegar)

## Quem vive aqui
-

## Lugares importantes
-

## Ganchos de aventura
- `,
  faction: `## O que querem

## Como agem
-

## Líderes e membros
- [[Nome do líder]]

## Aliados e inimigos
- `,
  npc: `## Aparência

## Personalidade
- fala:
- maneirismo:

## O que quer

## Ganchos de aventura
- `,
  event: `## Quando

## O que aconteceu

## Quem esteve envolvido
-

## Consequências
`,
  lore: `## Resumo

## Detalhes

## O que o povo comum acredita
`,
}
