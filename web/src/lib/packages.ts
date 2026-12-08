import type { KindCount } from '../api/types'
import { KIND_PT } from './format'

// O que um pacote traz, em uma linha: "320 monstros · 45 magias" (ADR 0040).
// Tipos internos (recursos, proficiências, regras…) ficam fora.
const SHOWN = ['monsters', 'spells', 'magic-items', 'equipment', 'classes', 'subclasses', 'races', 'subraces', 'backgrounds', 'feats']

export function packageSummary(kinds: KindCount[]): string {
  return SHOWN.flatMap((k) => kinds.filter((x) => x.kind === k))
    .map((x) => `${x.total.toLocaleString('pt-BR')} ${x.total === 1 ? singular(x.kind) : KIND_PT[x.kind].toLowerCase()}`)
    .join(' · ')
}

const singular = (kind: string) => (kind === 'magic-items' ? 'item mágico' : KIND_PT[kind].toLowerCase().replace(/s$/, ''))
