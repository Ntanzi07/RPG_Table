import type { IconType } from 'react-icons'
import {
  GiArrowCluster, GiBreastplate, GiBroadsword, GiCheckedShield, GiChestArmor, GiCrystalBall, GiCrystalWand, GiHammerNails,
  GiHolySymbol, GiHorseHead, GiKnapsack, GiLeatherArmor, GiLyre, GiPerspectiveDiceSixFacesRandom, GiPocketBow,
  GiSpellBook, GiStandingPotion, GiSwapBag,
} from 'react-icons/gi'
import type { Computed, Ref } from '../api/types'
import { signed } from './format'

// Item do jogo: o ícone pela categoria e a linha curta do que ele faz.
// Ícones de item são "coisa do jogo" → Game Icons (DESIGN.md §4).

export type ItemData = Record<string, unknown> & {
  equipment_category?: Ref; weapon_range?: string; armor_category?: string
  damage?: { damage_dice: string; damage_type: Ref }; two_handed_damage?: { damage_dice: string; damage_type: Ref }
  range?: { normal: number; long?: number }; throw_range?: { normal: number; long?: number }
  properties?: Ref[]; armor_class?: { base: number; dex_bonus: boolean; max_bonus?: number }
  str_minimum?: number; stealth_disadvantage?: boolean
  cost?: { quantity: number; unit: string }; weight?: number
  contents?: { item: Ref; quantity: number }[]; gear_category?: Ref; tool_category?: string
  rarity?: Ref
}
export type Attack = Computed['attacks'][number]

export function itemIcon(d?: ItemData): IconType {
  if (!d) return GiSwapBag
  const cat = d.equipment_category?.index ?? ''
  const gear = d.gear_category?.index ?? ''
  if (d.rarity) return GiCrystalWand
  if (cat === 'weapon') return d.weapon_range === 'Ranged' ? GiPocketBow : GiBroadsword
  if (cat === 'armor') {
    if (d.armor_category === 'Shield') return GiCheckedShield
    if (d.armor_category === 'Light') return GiLeatherArmor
    if (d.armor_category === 'Medium') return GiBreastplate
    return GiChestArmor
  }
  if (gear === 'ammunition') return GiArrowCluster
  if (gear === 'arcane-foci' || gear === 'druidic-foci') return GiCrystalBall
  if (gear === 'holy-symbols') return GiHolySymbol
  if (gear === 'equipment-packs') return GiKnapsack
  if (/spellbook/i.test(String(d.name))) return GiSpellBook
  if (gear === 'potion' || /potion|vial|flask/i.test(String(d.name))) return GiStandingPotion
  if (cat === 'tools') {
    if (d.tool_category === 'Musical Instrument') return GiLyre
    if (d.tool_category === 'Gaming Sets') return GiPerspectiveDiceSixFacesRandom
    return GiHammerNails
  }
  if (cat === 'mounts-and-vehicles') return GiHorseHead
  return GiSwapBag
}

export const dist = (r?: { normal: number; long?: number }) => r && (r.long ? `${r.normal}/${r.long} ft` : `${r.normal} ft`)

// A linha curta do cartão: o que o item faz em uma frase.
export function itemHeadline(d?: ItemData, attack?: Attack): string {
  if (!d) return ''
  if (attack) return `Ataque ${signed(attack.attackBonus)} · ${attack.damage} ${attack.damageType}`.trim()
  if (d.damage) return `${d.damage.damage_dice} ${d.damage.damage_type.name}`
  if (d.armor_class) {
    if (d.armor_category === 'Shield') return `CA +${d.armor_class.base}`
    return `CA ${d.armor_class.base}${d.armor_class.dex_bonus ? ` + DES${d.armor_class.max_bonus ? ` (máx. ${d.armor_class.max_bonus})` : ''}` : ''}`
  }
  if (d.contents?.length) return `${d.contents.length} itens dentro`
  return d.gear_category?.name ?? d.tool_category ?? d.equipment_category?.name ?? ''
}

