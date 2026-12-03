import type { Ability } from '../api/types'

export const ABILITIES: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha']

export const ABILITY_PT: Record<Ability, string> = {
  str: 'FOR', dex: 'DES', con: 'CON', int: 'INT', wis: 'SAB', cha: 'CAR',
}

export const ABILITY_NAME_PT: Record<Ability, string> = {
  str: 'Força', dex: 'Destreza', con: 'Constituição', int: 'Inteligência', wis: 'Sabedoria', cha: 'Carisma',
}

// Rótulos dos tipos do compêndio (kind = nome usado na API).
export const KIND_PT: Record<string, string> = {
  spells: 'Magias', monsters: 'Monstros', equipment: 'Equipamentos', 'magic-items': 'Itens mágicos',
  classes: 'Classes', subclasses: 'Subclasses', races: 'Raças', subraces: 'Sub-raças',
  backgrounds: 'Antecedentes', feats: 'Talentos', features: 'Recursos de classe', traits: 'Traços raciais',
  skills: 'Perícias', conditions: 'Condições', languages: 'Idiomas', 'damage-types': 'Tipos de dano',
  'weapon-properties': 'Propriedades de arma', 'magic-schools': 'Escolas de magia',
  'ability-scores': 'Atributos', alignments: 'Tendências', proficiencies: 'Proficiências',
  'equipment-categories': 'Categorias de equipamento', levels: 'Tabelas de nível',
  rules: 'Regras', 'rule-sections': 'Seções de regras',
}

// Tipos que aparecem primeiro no compêndio (o resto vai para "Mais").
export const MAIN_KINDS = ['spells', 'monsters', 'equipment', 'magic-items', 'classes', 'races', 'conditions', 'rule-sections']

// +3 / -1 / +0
export const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`)

// Converte a URL de referência do SRD (/api/2014/spells/fireball) na rota da tela.
export function refToPath(url?: string): string | null {
  const m = url?.match(/^\/api\/2014\/([^/]+)\/([^/]+)$/)
  return m ? `/compendio/${m[1]}/${m[2]}` : null
}

// Nome para mostrar: tradução quando houver.
// Conteúdo do jogo aparece em INGLÊS em todo lugar (ADR 0026): o SRD só tem pt para parte
// das coisas, e misturar ("Anão" com "Hill Dwarf") confundia. namePt/dataPt continuam no
// banco (a busca ainda acha "anão") e voltam quando existir a camada de tradução.
export const displayName = (e: { name: string }) => e.name

// Custos da compra de pontos (Livro do Jogador).
export const POINT_BUY_COST: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8]
