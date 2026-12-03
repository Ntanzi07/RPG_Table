import type { Ability } from '../api/types'

// O que o SRD não diz sobre cada classe e que ajuda a ESCOLHER: o papel numa
// frase e o atributo principal. Texto nosso (interface, em português); o resto
// do cartão (dado de vida, salvaguardas, armaduras) vem do compêndio.
// Classe criada pela mesa sem entrada aqui: o cartão mostra só os dados.
export type ClassInfo = { role: string; primary: Ability[] }

export const CLASS_INFO: Record<string, ClassInfo> = {
  barbarian: { role: 'Combatente furioso: aguenta muito dano e bate forte.', primary: ['str'] },
  bard: { role: 'Artista e conjurador versátil: apoio, magia e lábia.', primary: ['cha'] },
  cleric: { role: 'Sacerdote: cura, protege e conjura magia divina.', primary: ['wis'] },
  druid: { role: 'Guardião da natureza: magia e formas animais.', primary: ['wis'] },
  fighter: { role: 'Mestre das armas: sólido, direto e simples de jogar.', primary: ['str', 'dex'] },
  monk: { role: 'Lutador ágil de mãos vazias, movido a ki.', primary: ['dex', 'wis'] },
  paladin: { role: 'Guerreiro sagrado: armadura pesada, cura e golpes divinos.', primary: ['str', 'cha'] },
  ranger: { role: 'Caçador e batedor: arco, rastreio e um pouco de magia.', primary: ['dex', 'wis'] },
  rogue: { role: 'Especialista furtivo: muitas perícias e Ataque Furtivo.', primary: ['dex'] },
  sorcerer: { role: 'Magia no sangue, moldada na hora com Metamagia.', primary: ['cha'] },
  warlock: { role: 'Poder emprestado de um patrono, em poucos espaços fortes.', primary: ['cha'] },
  wizard: { role: 'Estudioso arcano: o maior leque de magias do jogo.', primary: ['int'] },
}

// Armaduras do meta da classe ("light", "medium", "heavy", "shields") em português curto.
const ARMOR_PT: Record<string, string> = { light: 'leve', medium: 'média', heavy: 'pesada', shields: 'escudo' }

export function armorLine(armor: unknown): string {
  const list = Array.isArray(armor) ? (armor as string[]) : []
  if (!list.length) return 'nenhuma'
  const kinds = list.filter((a) => a !== 'shields').map((a) => ARMOR_PT[a] ?? a)
  return [kinds.length === 3 ? 'todas' : kinds.join(', '), list.includes('shields') && 'escudo'].filter(Boolean).join(' + ')
}
