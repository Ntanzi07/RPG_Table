// Tipos espelhando o que o backend devolve (server/internal/httpapi).
// Se mudar lá, mude aqui.

export type Health = {
  status: string
  db: string
  setupNeeded: boolean
  publicUrl: string
  googleEnabled: boolean
  loginImage: { url: string; focus: ImageFocus } // fundo da tela de entrada; url vazia = liso
  mailEnabled: boolean // SMTP configurado ("esqueci a senha" por e-mail)
  lanIps: string[] | null // IPs de rede do servidor (vazio no Docker)
  inContainer: boolean
}

export type User = {
  id: string
  username: string
  isAdmin: boolean
  email: string // vazio = sem e-mail
  google: boolean // entra com Google (ADR 0035)
  hasPassword: boolean // false = conta criada pelo Google, ainda sem senha
  photo: string // vazio = sem foto
  photoCrop: PhotoCrop
}
export type GoogleStart = { id: string; code: string; url: string; interval: number }
export type GoogleStatus = { status: 'pending' | 'ok' | 'new'; user?: User; email?: string; name?: string; emailTaken?: boolean }

// ---------- compêndio ----------
export type KindCount = { kind: string; total: number }

export type EntrySummary = {
  id: string
  kind: string
  slug: string
  name: string
  namePt: string | null
  source: string
  meta: Record<string, unknown>
}

export type Entry = EntrySummary & {
  data: Record<string, unknown>
  dataPt: Record<string, unknown> | null
  private: boolean
}

export type SearchResult = { total: number; items: EntrySummary[] }

// Referência dentro dos dados do SRD: {index, name, url: "/api/2014/{kind}/{slug}"}
export type Ref = { index: string; name: string; url?: string }

// ---------- fichas ----------
export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'
export type Abilities = Partial<Record<Ability, number>>
export type ClassLevel = { class: string; subclass: string; level: number }
export type Item = { kind: 'equipment' | 'magic-items'; slug: string; name?: string; qty: number; equipped: boolean; notes?: string }
export type SpellRef = { slug: string; prepared: boolean }
export type AbilityMethod = 'rolled' | 'point-buy' | 'standard-array'

export type Choices = {
  raceAbilities: Ability[]; proficiencies: string[]; languages: string[]
  features?: Record<string, string[]> // slug do recurso → opções marcadas (ADR 0038)
}

// O que o PUT/POST recebe (e o que vem em "sheet").
export type Sheet = {
  name: string
  race: string
  subrace: string
  background: string
  classes: ClassLevel[]
  abilityMethod: AbilityMethod
  abilities: Abilities
  abilityAdjust: Abilities
  skills: string[]
  inventory: Item[]
  spells: SpellRef[]
  hpMaxOverride: number | null
  acBonus: number
  choices: Choices
  alignment: string
  xp: number
  currency: Record<string, number>
  hpCurrent: number | null
  hpTemp: number
  story: string
  appearance: string
  personality: string
  notes: string
}

// Conjuração de uma classe. mode: known (lista fixa), prepared (prepara da lista toda),
// spellbook (mago: grimório + preparadas).
export type Spellcasting = {
  class: string
  classSlug: string
  ability: Ability
  saveDc: number
  attackBonus: number
  cantripsKnown: number
  slots: Record<string, number>
  subclassSpells?: { slug: string; name: string }[] // domínio, juramento ou recurso: sempre preparadas
  listSpells?: SpellOut[] // patrono do bruxo: entram na lista para aprender
  list: string // classe dona da lista de magias (Spellblade: Wizard)
  mode: '' | 'known' | 'prepared' | 'spellbook'
  maxLevel: number
  spellsKnown: number
  preparedMax: number
}

export type SpellOut = {
  slug: string; name: string; level: number; school: string; prepared: boolean
  concentration: boolean; ritual: boolean; castingTime: string; range: string; offList?: boolean
}

// Escolha que um recurso de classe ou raça pede (rules/choices.go).
export type PickedOption = { kind?: string; slug: string; name: string }
export type FeatureChoice = {
  key: string
  type: 'feature' | 'invocation' | 'expertise' | 'enemy' | 'terrain' | 'humanoid' | 'language' | 'ability' | 'spell' | 'skill' | 'proficiency' | 'increase'
  kind: string
  slug: string
  name: string
  from: string
  class: string // vazio = raça
  level: number
  choose: number
  optional?: boolean
  done: boolean
  picked: PickedOption[]
  options: { kind?: string; slug: string; name: string; desc?: string; blocked?: string }[]
  spells?: { class: string; min: number; max: number }
}

export type Computed = {
  level: number
  proficiencyBonus: number
  abilities: Record<Ability, { base: number; racial: number; adjust: number; score: number; mod: number }>
  saves: Record<Ability, { mod: number; proficient: boolean }>
  skills: { slug: string; name: string; ability: Ability; mod: number; proficient: boolean; expertise?: boolean }[]
  passivePerception: number
  initiative: number
  speed: number
  hpMax: number
  hitDice: string[]
  ac: number
  acSource: string
  attacks: {
    slug: string
    name: string
    attackBonus: number
    damage: string
    twoHanded?: string
    damageType: string
    range: string
    properties: string[]
    proficient: boolean
    note?: string // bônus de recurso já somado
  }[]
  spellcasting: Spellcasting[]
  spells: SpellOut[] // magias da ficha resolvidas no compêndio (rules/spells.go)
  proficiencies: string[]
  languages: string[]
  features: { kind: string; slug: string; name: string; level: number; from: string; desc?: string; picks?: PickedOption[] }[]
  choices: FeatureChoice[]
  // peso (lb); itemWeights segue a ordem do inventário (null = sem peso no compêndio)
  carry?: { weight: number; capacity: number; itemWeights: (number | null)[] | null }
  warnings: string[]
}

export type CharacterPublic = {
  id: string
  ownerId: string
  ownerName: string
  name: string
  photo: string
  photoCrop: PhotoCrop
  race: string
  raceName: string
  subrace: string
  background: string
  classes: ClassLevel[]
  classSummary: string
  level: number
  story?: string
  appearance?: string
  canEdit: boolean
  campaignId: string | null // null = fora de campanha (ADR 0028)
  campaignName: string
}

// Campanha (ADR 0028): mundo, mapas e heróis próprios; uma ativa por vez.
export type Campaign = {
  id: string
  name: string
  summary: string
  createdAt: string
  master: boolean // eu mestro esta campanha (senão, jogo nela)
  masterName: string
  players: number
  heroes: number
  worldEntries: number
  maps: number
}

export type Member = { id: string; username: string; photo: string; photoCrop: PhotoCrop; master: boolean; heroes: string[] }

// Painel de sessão (rules/session.go). PV atual/temporário ficam em sheet.
export type DeathSaves = { successes: number; failures: number }
export type SessionData = {
  deathSaves: DeathSaves
  conditions: string[]
  exhaustion: number
  inspiration: boolean
  slotsUsed: Record<string, number> // círculo → gastos
  hitDiceUsed: number
  levelUp?: { class: string; from: number; to: number } // o mestre subiu o nível; some com levelUpSeen
}
// PATCH /api/characters/{id}/session: um campo por vez.
export type SessionOp = Partial<{
  rest: 'short' | 'long'
  damage: number
  heal: number
  hpCurrent: number
  hpTemp: number
  deathSaves: DeathSaves
  conditions: string[]
  exhaustion: number
  inspiration: boolean
  slotsUsed: Record<string, number>
  hitDiceUsed: number
  spendHitDice: { count: number; roll: number } // soma dos dados físicos; o servidor soma CON
  levelUpSeen: boolean
}>

export type CharacterFull = CharacterPublic & { sheet: Sheet; computed: Computed; session: SessionData }

export function isFull(c: CharacterPublic | CharacterFull): c is CharacterFull {
  return 'sheet' in c
}

export function emptySheet(): Sheet {
  return {
    name: '', race: '', subrace: '', background: '',
    classes: [{ class: '', subclass: '', level: 1 }],
    abilityMethod: 'point-buy',
    abilities: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
    abilityAdjust: {}, skills: [], inventory: [], spells: [],
    hpMaxOverride: null, acBonus: 0, alignment: '', xp: 0, currency: {},
    choices: { raceAbilities: [], proficiencies: [], languages: [], features: {} },
    hpCurrent: null, hpTemp: 0, story: '', appearance: '', personality: '', notes: '',
  }
}

// ---------- criador guiado: GET /api/builder/options (server/internal/rules/builder.go) ----------
export type Option = { slug: string; name: string; equip?: boolean }
export type Pick = { desc: string; choose: number; target: 'skills' | 'proficiencies' | 'languages'; options: Option[] }
export type ItemQty = { slug: string; name: string; qty: number; equip?: boolean }
export type EquipPick = { desc: string; choose: number; options: Option[] }
export type EquipSlot = { item?: ItemQty; pick?: EquipPick }
export type EquipChoice = { desc: string; alternatives: { label: string; slots: EquipSlot[] }[] }
export type StartingEquipment = { fixed: ItemQty[]; choices: EquipChoice[] }

// GET /api/builder/progression (rules/progression.go)
export type ProgFeature = { kind: string; slug?: string; name: string; desc?: string; subclass?: boolean }
export type Progression = {
  class: string
  name: string
  subclassLevel: number
  subclass?: string
  subclassName?: string
  columns: { key: string; label: string }[]
  levels: { level: number; profBonus: number; features: ProgFeature[]; values: Record<string, string> }[]
}

export type BuilderOptions = {
  race: { abilityBonus: { choose: number; options: { ability: Ability; bonus: number }[] } | null; picks: Pick[] }
  class: { hitDie: number; saves: Ability[]; picks: Pick[]; equipment: StartingEquipment }
  background: { picks: Pick[]; equipment: StartingEquipment; gold: number }
  grantedSkills: string[]
}

// ---------- mapas (ADR 0018) ----------
export type MapView = { cx: number; cy: number; zoom: number }
// battle = mapa de mesa (grid/tokens/névoa); scene = imagem do lugar (fundo de roleplay)
export type MapKind = 'battle' | 'scene'
export type MapData = {
  id: string
  name: string
  kind: MapKind
  image: string
  imageUrl: string
  width: number
  height: number
  gridSize: number
  gridOffsetX: number
  gridOffsetY: number
  showGrid: boolean
  feetPerCell: number
  diagonal: '5e' | 'alt'
  view: Partial<MapView>
  state: Record<string, unknown>
  fogEnabled: boolean
  fog: FogRun[] // quadrados REVELADOS (ADR 0021)
  combatRound: number // ADR 0044; 0 = sem combate
  turnTokenId: string | null // de quem é a vez (a mesa não recebe se o token estiver escondido)
}
// Faixa revelada da névoa: [linha, colunaInicial, colunaFinal]
export type FogRun = [number, number, number]
export type FogRect = { c1: number; r1: number; c2: number; r2: number }
export type FogOp =
  | { op: 'enable' | 'disable' | 'reveal-all' | 'cover-all' }
  | { op: 'reveal' | 'cover'; rect: FogRect }
// Token no mapa (ADR 0020). Posição em quadrados; size = quadrados ocupados (Grande = 2).
export type Token = {
  id: string
  mapId: string
  kind: 'character' | 'monster' | 'marker'
  characterId?: string
  monsterSlug?: string
  monsterSource?: string
  label: string
  size: number
  col: number
  row: number
  hidden: boolean
  photoUrl?: string
  photoCrop?: PhotoCrop
  speed?: number // deslocamento em pés (só o mestre recebe); ausente = move livre
  initiative?: number // ausente = fora da ordem
  down?: boolean // monstro com 0 PV
  hp: number // PV do monstro e bônus de iniciativa: só o mestre recebe
  hpMax?: number
  initBonus?: number
}
export type Cell = { col: number; row: number }
export type MapDetail = MapData & { tokens: Token[] }
// scene: cenário do Mundo na mesa (ADR 0030) — só título e imagem; map fica null
export type TableScene = { id: string; title: string; imageUrl: string }
// frozen: só o mestre recebe; os jogadores continuam vendo o mapa de antes (ADR 0048)
export type TableState = { map: MapData | null; tokens: Token[]; scene?: TableScene | null; frozen?: boolean }
export type StagePlace = { slug: string; title: string; summary: string; masterNotes: string }
export type SceneItem = { id: string; slug: string; title: string; imageUrl: string; crop: PhotoCrop; revealed: boolean; active: boolean }
// o que vai para o mapa, antes de saber em que quadrado
export type TokenSeed =
  | { kind: 'character'; characterId: string }
  | { kind: 'monster'; monsterSlug: string; monsterSource: string }
  | { kind: 'marker'; label: string }
export type NewToken = TokenSeed & { col: number; row: number; hidden?: boolean }
// (por extenso: o "Pick" do criador guiado esconde o Pick<> do TypeScript)
export type TokenPatch = {
  label?: string; size?: number; col?: number; row?: number; hidden?: boolean
  damage?: number; heal?: number; hpMax?: number; initiative?: number; clearInitiative?: boolean
}
export type CombatOp = { op: 'roll'; tokenId?: string } | { op: 'start' | 'next' | 'prev' | 'end' }

export type MapListItem = { id: string; name: string; kind: MapKind; imageUrl: string; width: number; height: number; active: boolean }
// (escrito por extenso: o tipo "Pick" do criador guiado, acima, esconde o Pick<> do TypeScript)
export type MapSettings = {
  name: string; gridSize: number; gridOffsetX: number; gridOffsetY: number
  showGrid: boolean; feetPerCell: number; diagonal: '5e' | 'alt'
}

// ---------- mundo (ADR 0023) ----------
export type WorldKind = 'place' | 'faction' | 'npc' | 'event' | 'lore'
export type WorldRef = { slug: string; title: string; kind: WorldKind; revealed: boolean }
// enquadramento: o ponto da imagem (em %) que fica no centro do corte, e o zoom (100 a 300)
export type ImageFocus = { x: number; y: number; zoom: number }
// Recorte da imagem em cada formato (ADRs 0046 e 0047); ausente = o padrão (lib/crop.ts).
export type PhotoCrop = { tall?: ImageFocus; square?: ImageFocus; wide?: ImageFocus; card?: ImageFocus }
export type ImageLayout = 'wide' | 'tall' // página do mundo: banner ou retrato
export type PhotoChange = { file: File | null; crop: PhotoCrop; layout?: ImageLayout } // sem arquivo, muda só o recorte
export type WorldItem = WorldRef & {
  id: string; summary: string; imageUrl?: string; layout: ImageLayout; crop: PhotoCrop; parentId?: string
  position: number // ordem entre irmãos: a linha do tempo (ADR 0029)
  period?: string // "quando", no mundo do jogo
  links?: string[] // slugs citados com [[...]] que quem lê pode ver (só na lista)
}
export type WorldEntry = WorldItem & {
  body: string
  ancestors: WorldRef[]
  children: WorldItem[]
  backlinks: WorldRef[]
  master?: { notes: string; mapId?: string; monsterSlug?: string; monsterSource?: string } // só o mestre recebe
}
export type WorldInput = {
  kind: WorldKind; title: string; summary: string; body: string; masterNotes: string
  parentId: string; mapId: string; monsterSlug: string; monsterSource: string; revealed: boolean
  period: string; layout: ImageLayout; crop: PhotoCrop
}
