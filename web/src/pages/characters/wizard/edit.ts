// Regras puras do modo edição do criador (ADR 0033).
import type { Pick, Sheet } from '../../../api/types'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// Quais campos o jogador mexeu desde que abriu a tela.
export function changedKeys(base: Sheet, now: Sheet): (keyof Sheet)[] {
  return (Object.keys(now) as (keyof Sheet)[]).filter((k) => !same(base[k], now[k]))
}

// Junta o que o jogador mudou com a ficha como está AGORA no servidor: se o mestre subiu o
// nível ou um item entrou enquanto a tela estava aberta, o campo que ele não tocou não volta atrás.
export function mergeEdits(base: Sheet, now: Sheet, fresh: Sheet): Sheet {
  const mine = Object.fromEntries(changedKeys(base, now).map((k) => [k, now[k]]))
  return { ...fresh, ...mine }
}

// Escolhas que dividem opções (perícias da classe + da raça, idiomas da raça + do antecedente)
// viram UM quadro com a soma: separadas, marcar numa contava também na outra.
export type PickFrom = { from: string; pick: Pick }
export type PickGroup = { picks: PickFrom[]; choose: number; options: Pick['options']; target: Pick['target'] }

export function groupPicks(all: PickFrom[]): PickGroup[] {
  const groups: PickGroup[] = []
  for (const x of all) {
    const mine = new Set(x.pick.options.map((o) => o.slug))
    const g = groups.find((y) => y.target === x.pick.target && y.options.some((o) => mine.has(o.slug)))
    if (!g) {
      groups.push({ picks: [x], choose: x.pick.choose, options: x.pick.options, target: x.pick.target })
      continue
    }
    const known = new Set(g.options.map((o) => o.slug))
    g.picks.push(x)
    g.choose += x.pick.choose
    g.options = [...g.options, ...x.pick.options.filter((o) => !known.has(o.slug))].sort((a, b) => a.name.localeCompare(b.name))
  }
  return groups
}

// As escolhidas cabem nas vagas? Cada uma ocupa a vaga mais restrita que a aceita
// (a lista da classe antes do "qualquer perícia" da raça).
export function fits(g: PickGroup, chosen: string[]): boolean {
  const slots = g.picks.map(({ pick }) => ({ left: pick.choose, options: new Set(pick.options.map((o) => o.slug)) }))
    .sort((a, b) => a.options.size - b.options.size)
  return chosen.every((c) => {
    const slot = slots.find((x) => x.left > 0 && x.options.has(c))
    if (slot) slot.left--
    return !!slot
  })
}
