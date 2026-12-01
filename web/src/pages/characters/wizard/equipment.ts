// Transforma as escolhas de equipamento inicial do assistente em inventário.
// Função pura (sem React): fácil de entender e de testar.

import type { BuilderOptions, Item, StartingEquipment } from '../../../api/types'

// Para cada "(a) ou (b)": qual alternativa foi escolhida e, dentro dela,
// quais itens em cada "escolha N de uma categoria" (índice do slot → slugs).
export type EquipSelection = { alt: number; picks: Record<number, string[]> }
export type Selections = Record<string, EquipSelection> // chave: "class-0", "bg-1"...

export function buildInventory(opts: BuilderOptions, sel: Selections): Item[] {
  const bag = new Map<string, Item>()
  const add = (slug: string, name: string, qty: number, equip?: boolean) => {
    const prev = bag.get(slug)
    if (prev) prev.qty += qty
    else bag.set(slug, { kind: 'equipment', slug, name, qty, equipped: !!equip })
  }

  const sources: [string, StartingEquipment][] = [['class', opts.class.equipment], ['bg', opts.background.equipment]]
  for (const [src, eq] of sources) {
    eq.fixed.forEach((it) => add(it.slug, it.name, it.qty, it.equip))
    eq.choices.forEach((ch, i) => {
      const s = sel[`${src}-${i}`]
      const alt = s && ch.alternatives[s.alt]
      if (!alt) return // ainda não escolheu
      alt.slots.forEach((slot, j) => {
        if (slot.item) add(slot.item.slug, slot.item.name, slot.item.qty, slot.item.equip)
        if (slot.pick) {
          for (const slug of s.picks[j] ?? []) {
            const o = slot.pick.options.find((x) => x.slug === slug)
            if (o) add(o.slug, o.name, 1, o.equip)
          }
        }
      })
    })
  }
  return [...bag.values()]
}

// Quantas escolhas de equipamento ainda faltam (para o indicador do passo).
export function pendingEquipment(opts: BuilderOptions, sel: Selections): number {
  let pending = 0
  const sources: [string, StartingEquipment][] = [['class', opts.class.equipment], ['bg', opts.background.equipment]]
  for (const [src, eq] of sources) {
    eq.choices.forEach((ch, i) => {
      const s = sel[`${src}-${i}`]
      if (!s) return void pending++
      ch.alternatives[s.alt]?.slots.forEach((slot, j) => {
        if (slot.pick && (s.picks[j]?.filter(Boolean).length ?? 0) < slot.pick.choose) pending++
      })
    })
  }
  return pending
}
