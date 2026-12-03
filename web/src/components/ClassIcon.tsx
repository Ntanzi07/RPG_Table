import type { IconType } from 'react-icons'
import {
  GiAngelWings, GiBattleAxe, GiCloakDagger, GiCrossedSwords, GiEvilBook, GiFireRay, GiHolySymbol, GiLyre,
  GiMeditation, GiOakLeaf, GiPocketBow, GiPointyHat, GiSwordsEmblem,
} from 'react-icons/gi'

// Ícone de cada classe (Game Icons, DESIGN.md §4). Classe da mesa: ícone genérico.
const ICONS: Record<string, IconType> = {
  barbarian: GiBattleAxe,
  bard: GiLyre,
  cleric: GiHolySymbol,
  druid: GiOakLeaf,
  fighter: GiCrossedSwords,
  monk: GiMeditation,
  paladin: GiAngelWings,
  ranger: GiPocketBow,
  rogue: GiCloakDagger,
  sorcerer: GiFireRay,
  warlock: GiEvilBook,
  wizard: GiPointyHat,
}

export function ClassIcon({ slug, size = 28 }: { slug: string; size?: number }) {
  const Icon = ICONS[slug] ?? GiSwordsEmblem
  return <Icon size={size} aria-hidden className="class-icon" />
}
