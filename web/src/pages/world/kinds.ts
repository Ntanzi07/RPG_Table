import { BookOpen, CalendarDays, Flag, MapPin, UserRound, type LucideIcon } from 'lucide-react'
import type { WorldItem, WorldKind } from '../../api/types'

// Tipos de entrada do Mundo e o MODELO de seções de cada um (ADR 0023).
// Os modelos são só esqueletos para preencher — a lore é do mestre.

// section = pedaço da URL da seção na campanha (/campanhas/:id/lugares).
export const KINDS: { kind: WorldKind; Icon: LucideIcon; label: string; plural: string; section: string }[] = [
  { kind: 'place', Icon: MapPin, label: 'Lugar', plural: 'Lugares', section: 'lugares' },
  { kind: 'faction', Icon: Flag, label: 'Facção', plural: 'Facções', section: 'faccoes' },
  { kind: 'npc', Icon: UserRound, label: 'Personagem', plural: 'Personagens', section: 'personagens' },
  { kind: 'event', Icon: CalendarDays, label: 'Evento', plural: 'Eventos', section: 'eventos' },
  { kind: 'lore', Icon: BookOpen, label: 'Lore', plural: 'Lore', section: 'lore' },
]
export const kindInfo = (k: WorldKind) => KINDS.find((x) => x.kind === k)!
export const kindBySection = (s: string) => KINDS.find((x) => x.section === s)

// Endereços dentro de uma campanha (ADR 0029).
export const campaignPath = (cid: string) => `/campanhas/${cid}`
export const sectionPath = (cid: string, k: WorldKind) => `/campanhas/${cid}/${kindInfo(k).section}`
export const entryPath = (cid: string, slug: string) => `/campanhas/${cid}/e/${slug}`
export const newEntryPath = (cid: string, k: WorldKind, parentId?: string) =>
  `/campanhas/${cid}/nova?tipo=${k}${parentId ? `&dentro=${parentId}` : ''}`
// Ordem da linha do tempo (position), com o nome desempatando.
export const byPosition = (a: WorldItem, b: WorldItem) => a.position - b.position || a.title.localeCompare(b.title)
export const indexBySlug = (world: WorldItem[]) => new Map(world.map((e) => [e.slug, e]))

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
  event: `## O que aconteceu

## Quem esteve envolvido
-

## Consequências
`,
  lore: `## Resumo

## Detalhes

## O que o povo comum acredita
`,
}

// A tela da mesa leva a campanha no endereço: a TV abre sempre a mesa certa.
export const tablePath = (cid: string) => `/mesa?campanha=${cid}`
