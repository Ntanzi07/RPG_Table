import type { IconType } from 'react-icons'
import {
  GiCharm, GiCrystalBall, GiDualityMask, GiFireball, GiMagicPortal, GiMagicShield, GiSkullCrossedBones, GiSpellBook,
  GiTransform,
} from 'react-icons/gi'

// Ícone da escola de magia (Game Icons — "coisa do jogo", DESIGN.md §4).
// Até cada magia ganhar a própria imagem, a escola é o que a identifica de relance.
const SCHOOLS: Record<string, IconType> = {
  abjuration: GiMagicShield,
  conjuration: GiMagicPortal,
  divination: GiCrystalBall,
  enchantment: GiCharm,
  evocation: GiFireball,
  illusion: GiDualityMask,
  necromancy: GiSkullCrossedBones,
  transmutation: GiTransform,
}
export const schoolIcon = (school?: string): IconType => SCHOOLS[(school ?? '').toLowerCase()] ?? GiSpellBook
