// Barra lateral do compêndio (ADR 0032): os tipos agrupados e, para alguns, os subtipos.
// Os subtipos são facetas do servidor (compendium/filters.go): o valor vem em inglês, como
// no meta; aqui só o rótulo da navegação vira português (valor sem tradução aparece como veio).

export const NAV_GROUPS: { title: string; kinds: string[] }[] = [
  { title: 'Jogo', kinds: ['spells', 'monsters', 'equipment', 'magic-items'] },
  { title: 'Personagem', kinds: ['classes', 'subclasses', 'races', 'subraces', 'backgrounds', 'feats', 'features', 'traits', 'proficiencies', 'levels'] },
  {
    title: 'Regras',
    kinds: ['conditions', 'rule-sections', 'rules', 'skills', 'languages', 'damage-types', 'magic-schools',
      'weapon-properties', 'ability-scores', 'alignments', 'equipment-categories'],
  },
]

// Qual faceta vira subtipo de cada tipo: param = nome na URL, facet = chave do meta.
export type SubNav = { param: string; facet: string; label: (v: string) => string; groups?: (v: string) => string }
export const SUB_NAV: Record<string, SubNav> = {
  spells: { param: 'effect', facet: 'effects', label: (v) => EFFECT_PT[v] ?? v },
  monsters: { param: 'type', facet: 'type', label: (v) => MONSTER_TYPE_PT[v.toLowerCase()] ?? v },
  equipment: { param: 'sub', facet: 'sub', label: (v) => EQUIP_SUB[v]?.[1] ?? v, groups: (v) => EQUIP_SUB[v]?.[0] ?? 'Outros' },
  'magic-items': { param: 'category', facet: 'category', label: (v) => MAGIC_CATEGORY_PT[v] ?? v },
}

// "cura" primeiro, depois os tipos de dano em ordem alfabética do rótulo.
const EFFECT_PT: Record<string, string> = {
  healing: 'Cura', acid: 'Ácido', bludgeoning: 'Concussão', cold: 'Frio', fire: 'Fogo', force: 'Força',
  lightning: 'Elétrico', necrotic: 'Necrótico', piercing: 'Perfurante', poison: 'Veneno', psychic: 'Psíquico',
  radiant: 'Radiante', slashing: 'Cortante', thunder: 'Trovão',
}

const MONSTER_TYPE_PT: Record<string, string> = {
  aberration: 'Aberração', beast: 'Fera', celestial: 'Celestial', construct: 'Constructo', dragon: 'Dragão',
  elemental: 'Elemental', fey: 'Fada', fiend: 'Ínfero', giant: 'Gigante', humanoid: 'Humanoide',
  monstrosity: 'Monstruosidade', ooze: 'Limo', plant: 'Planta', undead: 'Morto-vivo', 'swarm of tiny beasts': 'Enxame',
}

// subcategoria do equipamento → [grupo, rótulo]; a ordem aqui é a ordem na barra.
const EQUIP_SUB: Record<string, [string, string]> = {
  'Simple Melee': ['Armas', 'Simples corpo a corpo'],
  'Simple Ranged': ['Armas', 'Simples à distância'],
  'Martial Melee': ['Armas', 'Marciais corpo a corpo'],
  'Martial Ranged': ['Armas', 'Marciais à distância'],
  Ammunition: ['Armas', 'Munição'],
  'Light Armor': ['Armaduras', 'Leves'],
  'Medium Armor': ['Armaduras', 'Médias'],
  'Heavy Armor': ['Armaduras', 'Pesadas'],
  Shield: ['Armaduras', 'Escudos'],
  'Standard Gear': ['Aventura', 'Equipamento comum'],
  'Equipment Packs': ['Aventura', 'Pacotes'],
  Kits: ['Aventura', 'Kits'],
  'Arcane Foci': ['Aventura', 'Focos arcanos'],
  'Druidic Foci': ['Aventura', 'Focos druídicos'],
  'Holy Symbols': ['Aventura', 'Símbolos sagrados'],
  "Artisan's Tools": ['Ferramentas', 'De artesão'],
  'Musical Instrument': ['Ferramentas', 'Instrumentos musicais'],
  'Gaming Sets': ['Ferramentas', 'Jogos'],
  'Other Tools': ['Ferramentas', 'Outras'],
  'Mounts and Other Animals': ['Montarias e veículos', 'Montarias e animais'],
  'Tack, Harness, and Drawn Vehicles': ['Montarias e veículos', 'Arreios e carroças'],
  'Waterborne Vehicles': ['Montarias e veículos', 'Embarcações'],
}
export const EQUIP_SUB_ORDER = Object.keys(EQUIP_SUB)

const MAGIC_CATEGORY_PT: Record<string, string> = {
  'Wondrous Item': 'Itens maravilhosos', Weapon: 'Armas', Armor: 'Armaduras', Potion: 'Poções', Ring: 'Anéis',
  Staff: 'Cajados', Wand: 'Varinhas', Rod: 'Bastões', Scroll: 'Pergaminhos', Ammunition: 'Munição', Shield: 'Escudos',
}
