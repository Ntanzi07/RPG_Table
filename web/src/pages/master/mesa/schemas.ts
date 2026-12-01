// Esquemas dos formulários do conteúdo da mesa (ADR 0016).
// Cada tipo diz: quais campos mostrar e como transformar os valores do
// formulário no JSON no formato do SRD (o que o motor de regras entende).
// Os valores do formulário também vão em data._form: editar depois é só
// recarregar esse objeto, sem precisar "desconverter" o JSON.

export type FormValues = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

export type FieldDef = {
  key: string
  label: string
  type: 'text' | 'number' | 'textarea' | 'select' | 'checkbox' | 'ref' | 'refs' | 'bonuses' | 'named-list'
  options?: string[] // select
  kind?: string // ref/refs: tipo do compêndio
  withLevel?: boolean // named-list: cada item tem nível
  hint?: string
  show?: (f: FormValues) => boolean
}

export type Schema = {
  label: string
  fields: FieldDef[]
  toData: (f: FormValues) => Record<string, unknown>
}

const ref = (kind: string, slug: string, name: string) => ({ index: slug, name, url: `/api/2014/${kind}/${slug}` })
type R = { slug: string; name: string }
const refs = (kind: string, list?: R[]) => (list ?? []).map((r) => ref(kind, r.slug, r.name))
const ABBR: Record<string, string> = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' }
const bonuses = (list?: { ability: string; bonus: number }[]) =>
  (list ?? []).filter((b) => b.ability).map((b) => ({ ability_score: ref('ability-scores', b.ability, ABBR[b.ability]), bonus: Number(b.bonus) }))
const desc = (t?: string) => (t ? t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : [])

// Campos comuns a todos os tipos (ADR 0012: mecânica + resumo próprio + página).
const common: FieldDef[] = [
  { key: 'summary', label: 'Resumo (com suas palavras)', type: 'textarea', hint: 'não copie o texto do livro — explique como explicaria na mesa' },
  { key: 'pageRef', label: 'Referência', type: 'text', hint: 'ex.: LdJ p. 73 · ou "lore da mesa"' },
]
const base = (f: FormValues) => ({ desc: desc(f.summary), page_ref: f.pageRef || undefined })

const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']

export const SCHEMAS: Record<string, Schema> = {
  races: {
    label: 'Raça',
    fields: [
      { key: 'speed', label: 'Deslocamento (ft)', type: 'number' },
      { key: 'size', label: 'Tamanho', type: 'select', options: SIZES },
      { key: 'bonuses', label: 'Bônus de atributo', type: 'bonuses' },
      { key: 'traits', label: 'Traços (do compêndio)', type: 'refs', kind: 'traits', hint: 'traços próprios: descreva no resumo' },
      { key: 'languages', label: 'Idiomas', type: 'refs', kind: 'languages' },
      ...common,
    ],
    toData: (f) => ({
      ...base(f), speed: Number(f.speed) || 30, size: f.size || 'Medium',
      ability_bonuses: bonuses(f.bonuses), traits: refs('traits', f.traits), languages: refs('languages', f.languages),
    }),
  },
  subraces: {
    label: 'Sub-raça',
    fields: [
      { key: 'race', label: 'Raça', type: 'ref', kind: 'races' },
      { key: 'bonuses', label: 'Bônus de atributo (além da raça)', type: 'bonuses' },
      { key: 'traits', label: 'Traços', type: 'refs', kind: 'traits' },
      ...common,
    ],
    toData: (f) => ({
      ...base(f), race: f.race ? ref('races', f.race.slug, f.race.name) : undefined,
      ability_bonuses: bonuses(f.bonuses), racial_traits: refs('traits', f.traits),
    }),
  },
  subclasses: {
    label: 'Subclasse',
    fields: [
      { key: 'class', label: 'Classe', type: 'ref', kind: 'classes' },
      { key: 'flavor', label: 'Tipo', type: 'text', hint: 'ex.: Arquétipo Marcial, Juramento, Círculo' },
      { key: 'features', label: 'Recursos por nível', type: 'named-list', withLevel: true },
      ...common,
    ],
    toData: (f) => ({
      ...base(f), class: f.class ? ref('classes', f.class.slug, f.class.name) : undefined, subclass_flavor: f.flavor,
      features: (f.features ?? []).filter((x: FormValues) => x.name).map((x: FormValues) => ({ level: Number(x.level) || 1, name: x.name, desc: x.desc })),
    }),
  },
  backgrounds: {
    label: 'Antecedente',
    fields: [
      { key: 'skills', label: 'Perícias concedidas', type: 'refs', kind: 'skills' },
      { key: 'languageChoose', label: 'Idiomas à escolha (quantos)', type: 'number' },
      { key: 'equipment', label: 'Equipamento inicial', type: 'refs', kind: 'equipment' },
      { key: 'gold', label: 'Ouro inicial (po)', type: 'number' },
      { key: 'featureName', label: 'Característica (nome)', type: 'text' },
      { key: 'featureDesc', label: 'Característica (o que faz)', type: 'textarea' },
      ...common,
    ],
    toData: (f) => ({
      ...base(f),
      starting_proficiencies: (f.skills ?? []).map((s: R) => ref('proficiencies', `skill-${s.slug}`, `Skill: ${s.name}`)),
      language_options: Number(f.languageChoose) > 0
        ? { choose: Number(f.languageChoose), type: 'languages', from: { option_set_type: 'resource_list' } } : undefined,
      starting_equipment: (f.equipment ?? []).map((e: R) => ({ equipment: ref('equipment', e.slug, e.name), quantity: 1 })),
      starting_gold: Number(f.gold) > 0 ? { quantity: Number(f.gold), unit: 'gp' } : undefined,
      feature: f.featureName ? { name: f.featureName, desc: desc(f.featureDesc) } : undefined,
    }),
  },
  equipment: {
    label: 'Equipamento',
    fields: [
      { key: 'category', label: 'Categoria', type: 'select', options: ['Weapon', 'Armor', 'Adventuring Gear'] },
      { key: 'weaponCategory', label: 'Tipo de arma', type: 'select', options: ['Simple', 'Martial'], show: (f) => f.category === 'Weapon' },
      { key: 'weaponRange', label: 'Corpo a corpo / distância', type: 'select', options: ['Melee', 'Ranged'], show: (f) => f.category === 'Weapon' },
      { key: 'damageDice', label: 'Dano (ex.: 1d8)', type: 'text', show: (f) => f.category === 'Weapon' },
      { key: 'damageType', label: 'Tipo de dano', type: 'ref', kind: 'damage-types', show: (f) => f.category === 'Weapon' },
      { key: 'properties', label: 'Propriedades', type: 'refs', kind: 'weapon-properties', show: (f) => f.category === 'Weapon' },
      { key: 'rangeNormal', label: 'Alcance normal (ft)', type: 'number', show: (f) => f.category === 'Weapon' },
      { key: 'rangeLong', label: 'Alcance longo (ft)', type: 'number', show: (f) => f.category === 'Weapon' && f.weaponRange === 'Ranged' },
      { key: 'armorCategory', label: 'Tipo de armadura', type: 'select', options: ['Light', 'Medium', 'Heavy', 'Shield'], show: (f) => f.category === 'Armor' },
      { key: 'acBase', label: 'CA base', type: 'number', show: (f) => f.category === 'Armor' },
      { key: 'dexBonus', label: 'Soma DES', type: 'checkbox', show: (f) => f.category === 'Armor' },
      { key: 'maxBonus', label: 'DES máxima', type: 'number', hint: 'vazio = sem limite', show: (f) => f.category === 'Armor' && f.dexBonus },
      { key: 'cost', label: 'Preço (po)', type: 'number' },
      { key: 'weight', label: 'Peso (lb)', type: 'number' },
      ...common,
    ],
    toData: (f) => {
      const cat = f.category || 'Adventuring Gear'
      const catSlug = cat === 'Adventuring Gear' ? 'adventuring-gear' : cat.toLowerCase()
      const d: Record<string, unknown> = {
        ...base(f), equipment_category: ref('equipment-categories', catSlug, cat),
        cost: f.cost ? { quantity: Number(f.cost), unit: 'gp' } : undefined, weight: f.weight ? Number(f.weight) : undefined,
      }
      if (cat === 'Weapon') Object.assign(d, {
        weapon_category: f.weaponCategory || 'Simple', weapon_range: f.weaponRange || 'Melee',
        damage: { damage_dice: f.damageDice || '1d4', damage_type: f.damageType ? ref('damage-types', f.damageType.slug, f.damageType.name) : undefined },
        properties: refs('weapon-properties', f.properties),
        range: { normal: Number(f.rangeNormal) || 5, long: Number(f.rangeLong) || undefined },
      })
      if (cat === 'Armor') Object.assign(d, {
        armor_category: f.armorCategory || 'Light',
        armor_class: { base: Number(f.acBase) || 10, dex_bonus: !!f.dexBonus, max_bonus: f.maxBonus ? Number(f.maxBonus) : undefined },
      })
      return d
    },
  },
  'magic-items': {
    label: 'Item mágico',
    fields: [
      { key: 'rarity', label: 'Raridade', type: 'select', options: ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary', 'Artifact'] },
      { key: 'category', label: 'Categoria', type: 'select', options: ['Wondrous Items', 'Weapon', 'Armor', 'Ring', 'Wand', 'Staff', 'Rod', 'Potion', 'Scroll'] },
      ...common,
    ],
    toData: (f) => ({
      ...base(f), rarity: { name: f.rarity || 'Common' },
      equipment_category: ref('equipment-categories', (f.category || 'Wondrous Items').toLowerCase().replace(/ /g, '-'), f.category || 'Wondrous Items'),
    }),
  },
  spells: {
    label: 'Magia',
    fields: [
      { key: 'level', label: 'Nível (0 = truque)', type: 'number' },
      { key: 'school', label: 'Escola', type: 'ref', kind: 'magic-schools' },
      { key: 'castingTime', label: 'Tempo de conjuração', type: 'text', hint: 'ex.: 1 action' },
      { key: 'range', label: 'Alcance', type: 'text', hint: 'ex.: 60 feet' },
      { key: 'components', label: 'Componentes (V, S, M)', type: 'text' },
      { key: 'duration', label: 'Duração', type: 'text', hint: 'ex.: Instantaneous' },
      { key: 'concentration', label: 'Concentração', type: 'checkbox' },
      { key: 'ritual', label: 'Ritual', type: 'checkbox' },
      { key: 'classes', label: 'Classes', type: 'refs', kind: 'classes' },
      { key: 'higher', label: 'Em níveis superiores', type: 'textarea' },
      ...common,
    ],
    toData: (f) => ({
      ...base(f), level: Number(f.level) || 0, school: f.school ? ref('magic-schools', f.school.slug, f.school.name) : undefined,
      casting_time: f.castingTime, range: f.range, duration: f.duration,
      components: String(f.components ?? '').toUpperCase().split(/[\s,]+/).filter((c: string) => ['V', 'S', 'M'].includes(c)),
      concentration: !!f.concentration, ritual: !!f.ritual, classes: refs('classes', f.classes), higher_level: desc(f.higher),
    }),
  },
  monsters: {
    label: 'Monstro',
    fields: [
      { key: 'size', label: 'Tamanho', type: 'select', options: SIZES },
      { key: 'type', label: 'Tipo', type: 'text', hint: 'ex.: fiend, undead, aberration' },
      { key: 'alignment', label: 'Tendência', type: 'text' },
      { key: 'ac', label: 'CA', type: 'number' },
      { key: 'hp', label: 'PV', type: 'number' },
      { key: 'hitDice', label: 'Dados de vida', type: 'text', hint: 'ex.: 4d8+4' },
      { key: 'speed', label: 'Deslocamento', type: 'text', hint: 'ex.: 30 ft., voo 60 ft.' },
      { key: 'str', label: 'FOR', type: 'number' }, { key: 'dex', label: 'DES', type: 'number' },
      { key: 'con', label: 'CON', type: 'number' }, { key: 'int', label: 'INT', type: 'number' },
      { key: 'wis', label: 'SAB', type: 'number' }, { key: 'cha', label: 'CAR', type: 'number' },
      { key: 'cr', label: 'Nível de desafio', type: 'number', hint: '0.25 = 1/4' },
      { key: 'xp', label: 'XP', type: 'number' },
      { key: 'senses', label: 'Sentidos', type: 'text' },
      { key: 'languages', label: 'Idiomas', type: 'text' },
      { key: 'special', label: 'Habilidades especiais', type: 'named-list' },
      { key: 'actions', label: 'Ações', type: 'named-list' },
      ...common,
    ],
    toData: (f) => {
      const n = (k: string) => Number(f[k]) || 10
      const named = (l?: FormValues[]) => (l ?? []).filter((x) => x.name).map((x) => ({ name: x.name, desc: x.desc }))
      return {
        ...base(f), size: f.size || 'Medium', type: f.type || 'monstrosity', alignment: f.alignment || 'unaligned',
        armor_class: [{ type: 'natural', value: Number(f.ac) || 10 }], hit_points: Number(f.hp) || 1,
        hit_dice: f.hitDice, hit_points_roll: f.hitDice, speed: { walk: f.speed || '30 ft.' },
        strength: n('str'), dexterity: n('dex'), constitution: n('con'), intelligence: n('int'), wisdom: n('wis'), charisma: n('cha'),
        challenge_rating: Number(f.cr) || 0, xp: Number(f.xp) || 0,
        senses: f.senses ? { sentidos: f.senses } : {}, languages: f.languages || '',
        special_abilities: named(f.special), actions: named(f.actions),
      }
    },
  },
  feats: {
    label: 'Talento',
    fields: [{ key: 'prereq', label: 'Pré-requisito', type: 'text' }, ...common],
    toData: (f) => ({ ...base(f), prerequisites: f.prereq ? [{ type: 'text', desc: f.prereq }] : [] }),
  },
  conditions: {
    label: 'Condição',
    fields: common,
    toData: (f) => base(f),
  },
}
