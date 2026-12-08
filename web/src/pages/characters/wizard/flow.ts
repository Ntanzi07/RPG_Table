// O roteiro do criador: quais passos existem, quais são subtelas e quais somem.
// Funções puras (sem React).
import type { Computed, FeatureChoice, Sheet } from '../../../api/types'

// parent = subtela do passo de cima (Classe → Nível e Escolhas, Magias → Truques): não conta
// no "Passo X de N" e aparece menor e tracejada na linha do tempo. Se o passo de cima some
// (ex.: classe sem magias de círculo), a subtela vira um passo normal.
// editHint: o texto quando a ficha já existe (edição). short: o nome na linha do tempo.
export type Step = { name: string; short?: string; hint: string; editHint?: string; parent?: string }
export const STEPS: Step[] = [
  { name: 'Raça', hint: 'De onde o personagem vem: a raça dá atributos, deslocamento e traços.' },
  { name: 'Classe', hint: 'O que ele sabe fazer. Escolha uma — nível e subclasse vêm logo depois.' },
  { name: 'Nível e subclasse', short: 'Nível', parent: 'Classe', hint: 'Com que nível ele começa e, se já der, a subclasse. Veja o resumo do nível.', editHint: 'Nível, subclasse e, se tiver, as outras classes.' },
  { name: 'Escolhas', parent: 'Classe', hint: 'O que a classe deixa você decidir: estilo de luta, inimigo favorito, pacto…' },
  { name: 'Atributos', hint: 'Força, destreza e companhia — o bônus da raça já entra na conta.', editHint: 'Valores base e os ajustes que vieram depois (subir de nível, itens).' },
  { name: 'Antecedente', hint: 'Quem ele era antes da aventura, o que isso dá e a tendência dele.' },
  { name: 'Perícias', hint: 'Perícias, idiomas e ferramentas que você escolhe.' },
  { name: 'Magias', hint: 'Magias de círculo da classe, dentro do limite do nível. Toque no ⓘ para ler.' },
  { name: 'Truques', parent: 'Magias', hint: 'Truques: magias simples que ele usa à vontade, sem gastar espaço.' },
  { name: 'Equipamento', hint: 'O que vai na mochila. Toque num item para ver o que ele faz.', editHint: 'O inventário e as moedas como estão hoje.' },
  { name: 'Detalhes', hint: 'Nome, retrato e história.', editHint: 'Nome, retrato, textos e os números mudados à mão.' },
  { name: 'Revisão', hint: 'Confira tudo antes de criar.', editHint: 'Confira tudo antes de salvar.' },
]
export const STEP = Object.fromEntries(STEPS.map((x, i) => [x.name, i])) as Record<string, number>

const castingSteps = (c: Computed) => {
  const sc = c.spellcasting[0]
  return { Magias: !!sc?.mode && sc.maxLevel > 0, Truques: !!sc?.mode && sc.cantripsKnown > 0 }
}

// Cada escolha aparece num passo só (ADR 0045): junto da classe, menos as que dependem de
// algo que vem depois (aumento → atributos; especialização e idioma → perícias; magia e
// invocação → magias). Quem não conjura escolhe a magia do recurso em "Escolhas" mesmo.
export function choiceStep(ch: FeatureChoice, c: Computed): string {
  if (!ch.class) return 'Raça'
  if (['expertise', 'skill', 'proficiency', 'language'].includes(ch.type)) return 'Perícias'
  if (ch.type === 'spell' || ch.type === 'invocation') {
    const has = castingSteps(c)
    const cantrip = ch.type === 'invocation' || ch.spells?.max === 0
    if (cantrip && has.Truques) return 'Truques'
    if (has.Magias) return 'Magias'
    if (has.Truques) return 'Truques'
    return 'Escolhas'
  }
  return ch.type === 'ability' || ch.kind === 'feats' ? 'Atributos' : 'Escolhas'
}
export const choicesAt = (step: string, c?: Computed) => c?.choices.filter((ch) => choiceStep(ch, c) === step) ?? []

// Onde está a primeira escolha que falta ("Escolher" na ficha abre o editor ali).
export function pendingStep(c: Computed): number {
  const open = new Set(c.choices.filter((ch) => !ch.done && !ch.optional).map((ch) => choiceStep(ch, c)))
  const i = STEPS.findIndex((x) => open.has(x.name))
  return i < 0 ? STEP['Escolhas'] : i
}

// Magias e Truques só existem se a classe tem o que escolher NESTE nível.
// Sem cálculo ainda (primeira resposta do servidor), mostra: some depois, se for o caso.
export function visibleSteps(c?: Computed): boolean[] {
  return STEPS.map((x) => {
    if (!c) return true
    if (x.name === 'Magias' || x.name === 'Truques') return castingSteps(c)[x.name]
    if (x.name === 'Escolhas') return choicesAt('Escolhas', c).length > 0
    return true
  })
}

export type Flow = {
  order: number[] // índices visíveis, em ordem
  isSub: (i: number) => boolean
  number: (i: number) => number // número do passo principal (a subtela herda o de cima)
  count: number
  next: (i: number) => number | undefined
  prev: (i: number) => number | undefined
}

export function makeFlow(visible: boolean[]): Flow {
  const order = STEPS.map((_, i) => i).filter((i) => visible[i])
  const isSub = (i: number) => {
    const p = STEPS[i].parent
    return !!p && visible[STEP[p]]
  }
  const mains = order.filter((i) => !isSub(i))
  // primeiro visível depois/antes de i (i pode estar escondido)
  const next = (i: number) => order.find((j) => j > i)
  const prev = (i: number) => [...order].reverse().find((j) => j < i)
  return {
    order, isSub, next, prev,
    number: (i) => mains.filter((j) => j <= i).length,
    count: mains.length,
  }
}

// ✓ nos passos: indicação, não bloqueio (ADR 0013: avisar, não bloquear).
export function stepStatus(s: Sheet, pendingEquip: number, c?: Computed, subLevel?: number): boolean[] {
  const abilitiesDone = Object.values(s.abilities).filter((v) => v != null).length === 6
  const cl = s.classes[0]
  const spells = spellCounts(c)
  const done: Record<string, boolean> = {
    'Raça': !!s.race,
    'Classe': !!cl?.class,
    // subtela: completa quando a subclasse foi escolhida ou ainda não é hora dela
    'Nível e subclasse': !!cl?.class && subLevel !== undefined && (cl.level < subLevel || !!cl.subclass),
    'Atributos': abilitiesDone,
    'Antecedente': !!s.background,
    'Perícias': s.skills.length > 0,
    'Escolhas': !!c,
    'Equipamento': !!cl?.class && pendingEquip === 0,
    'Magias': spells.leveledDone,
    'Truques': spells.cantripsDone,
    'Detalhes': !!s.name.trim(),
    'Revisão': false,
  }
  // e nada pendente entre as escolhas que moram no passo
  return STEPS.map((x) => done[x.name] && choicesAt(x.name, c).every((ch) => ch.done || ch.optional))
}

// Magias: ✓ quando truques / magias chegaram ao limite da classe (ou ela não conjura).
function spellCounts(c?: Computed) {
  const sc = c?.spellcasting[0]
  if (!c || !sc || !sc.mode) return { cantripsDone: !!c, leveledDone: !!c }
  const sub = new Set((sc.subclassSpells ?? []).map((s) => s.slug))
  const cantrips = c.spells.filter((s) => s.level === 0 && !sub.has(s.slug)).length
  const leveled = c.spells.filter((s) => s.level > 0 && !sub.has(s.slug))
  const leveledDone = sc.mode === 'prepared' ? leveled.filter((s) => s.prepared).length >= sc.preparedMax
    : leveled.length >= sc.spellsKnown
  return { cantripsDone: cantrips >= sc.cantripsKnown, leveledDone }
}

// Rascunhos antigos guardavam o passo pelo número; agora guardam o nome.
const V1 = ['Raça', 'Classe', 'Atributos', 'Antecedente', 'Perícias e escolhas', 'Equipamento', 'Magias', 'Detalhes', 'Revisão']
const V2 = ['Raça', 'Classe', 'Nível e subclasse', 'Atributos', 'Antecedente', 'Perícias e escolhas', 'Equipamento', 'Magias', 'Detalhes', 'Revisão']
export function draftStep(d: { step?: number; stepName?: string; v?: number }): number {
  const name = d.stepName ?? (d.v === 2 ? V2 : V1)[d.step ?? 0]
  return STEP[name === 'Perícias e escolhas' ? 'Perícias' : name] ?? 0
}
