import type { IconType } from 'react-icons'
import {
  GiAbstract050, GiBackpack, GiBattleGear, GiBookCover, GiBroadsword, GiBurningDot, GiCharacter, GiCheckedShield,
  GiCrystalWand, GiDragonHead, GiElfEar, GiFist, GiFootprint, GiHeartBeats, GiLaurelCrown, GiMagicSwirl, GiOpenBook,
  GiPoisonBottle, GiPolarStar, GiScrollUnfurled, GiSkills, GiSpellBook, GiStarsStack, GiSwordsEmblem, GiTalk, GiTreasureMap,
} from 'react-icons/gi'

// Ícone de cada tipo do compêndio. É "coisa do jogo", então vem do Game Icons
// (DESIGN.md §4; atribuição na tela de créditos). Tipo desconhecido: ícone neutro.
const ICONS: Record<string, IconType> = {
  spells: GiSpellBook,
  monsters: GiDragonHead,
  equipment: GiBroadsword,
  'magic-items': GiCrystalWand,
  classes: GiSwordsEmblem,
  subclasses: GiLaurelCrown,
  races: GiCharacter,
  subraces: GiElfEar,
  backgrounds: GiScrollUnfurled,
  feats: GiStarsStack,
  features: GiFist,
  traits: GiFootprint,
  skills: GiSkills,
  conditions: GiPoisonBottle,
  languages: GiTalk,
  'damage-types': GiBurningDot,
  'weapon-properties': GiBattleGear,
  'magic-schools': GiMagicSwirl,
  'ability-scores': GiHeartBeats,
  alignments: GiPolarStar,
  proficiencies: GiCheckedShield,
  'equipment-categories': GiBackpack,
  'rule-sections': GiOpenBook,
  rules: GiBookCover,
  levels: GiTreasureMap,
}

export function KindIcon({ kind, size = 22 }: { kind: string; size?: number }) {
  const Icon = ICONS[kind] ?? GiAbstract050
  return <Icon size={size} aria-hidden className="kind-icon" />
}
