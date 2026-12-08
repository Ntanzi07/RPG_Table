import type { FeatureChoice } from '../api/types'

// Ajuda para ESCOLHER (ADR 0045): o que o recurso faz e o que muda entre as opções.
// Texto nosso, em português e curto, como o CLASS_INFO. A regra completa (compêndio, em
// inglês) continua a um toque. O que não está aqui mostra o texto do compêndio.

// ---------- o que o recurso faz ----------
// Procura pelo slug do recurso (o primeiro que casar); senão, pelo tipo da escolha.
const FEATURE_HELP: [RegExp, string][] = [
  [/fighting-style/, 'Um bônus permanente para o seu jeito de lutar. Escolha pelo que você vai levar nas mãos: o bônus só vale com aquele tipo de arma ou defesa.'],
  [/^hunters-prey/, 'Uma técnica de ataque a mais, sempre ligada. O que muda é contra quem ela rende: um alvo forte, um alvo grande ou vários juntos.'],
  [/^defensive-tactics/, 'Uma defesa permanente. O que muda é o perigo que ela cobre.'],
  [/^multiattack$/, 'Um ataque em área com a sua arma. A diferença é de longe ou cercado.'],
  [/^superior-hunters-defense/, 'Uma defesa para os momentos críticos. O que muda é contra o que ela serve.'],
  [/^metamagic/, 'Truques para dobrar as regras das suas magias, pagos com pontos de feitiçaria. Em geral só um por magia.'],
  [/^pact-boon/, 'O presente do seu patrono. Muda o seu estilo: familiar, arma ou mais truques. Algumas invocações só abrem com um deles.'],
  [/^dragon-ancestor/, 'O dragão do seu sangue. Você fala dracônico e se dá melhor com dragões. A cor só muda o tipo de dano, que conta no 6º nível (mais dano e resistência).'],
  [/^circle-of-the-land/, 'A terra onde você virou druida. Ela dá magias sempre preparadas, que não contam no limite; a lista cresce até o 9º nível.'],
  [/^draconic-ancestry/, 'A cor do dragão define o seu sopro e a que dano você resiste. A força do sopro é a mesma em todas.'],
  [/^spell-mastery/, 'Uma magia do grimório que você passa a conjurar à vontade no círculo mais baixo dela, se estiver preparada.'],
  [/^signature-spell/, 'Duas magias de 3º círculo sempre preparadas. Cada uma sai de graça uma vez por descanso curto ou longo.'],
  [/^mystic-arcanum/, 'Uma magia deste círculo que você conjura uma vez por descanso longo, sem gastar espaço.'],
  [/magical-secrets/, 'Magias de qualquer classe, não só de bardo. Para você elas viram magias de bardo.'],
  [/^pact-of-the-tome/, 'Três truques de qualquer classe, guardados no seu livro. Não contam no limite.'],
]

const TYPE_HELP: Partial<Record<FeatureChoice['type'], string>> = {
  enemy: 'Você tem vantagem para rastrear esse tipo de criatura (Survival) e para lembrar o que sabe sobre ela (testes de Inteligência). O benefício é igual para todos: só muda a quem se aplica. Não aumenta ataque nem dano. Na dúvida, pergunte ao mestre o que mais aparece na campanha.',
  humanoid: 'Com “humanoids” você marca duas raças em vez de um tipo inteiro.',
  terrain: 'Nesse terreno, o bônus de proficiência dobra nos testes de Inteligência e Sabedoria com perícias que você tem. Em viagem, o grupo não se perde nem perde ritmo, e você acha o dobro de comida. O benefício é igual para todos: escolha onde a campanha se passa.',
  expertise: 'O bônus de proficiência conta em dobro no que você marcar. Escolha o que você mais vai rolar.',
  ability: 'Mais 2 pontos: +2 em um atributo ou +1 em dois, até 20. Um número par sobe o modificador. Com um talento, você troca os pontos por uma habilidade nova.',
  invocation: 'Pequenos poderes permanentes do seu patrono. Ao subir de nível você pode trocar um.',
}

// O nome "Favored Enemy: language" não explica sozinho de onde vem o idioma.
export function featureHelp(ch: FeatureChoice): string | undefined {
  if (ch.kind === 'subclasses' || ch.kind === 'feats') return undefined // o texto do pacote já é curto
  if (ch.type === 'language') return ch.slug.startsWith('favored-enemy') ? 'Um idioma falado pelo seu inimigo favorito, se ele falar algum.' : undefined
  return FEATURE_HELP.find(([re]) => re.test(ch.slug))?.[1] ?? TYPE_HELP[ch.type]
}

// ---------- o que muda em cada opção ----------
// what = o que faz; tip = para quem serve (ou o dado que ajuda a decidir).
export type OptionHelp = { what: string; tip?: string }

const STYLES: Record<string, OptionHelp> = {
  'archery': { what: '+2 para acertar com armas de ataque à distância.', tip: 'Bom para arco e besta.' },
  'defense': { what: '+1 na CA enquanto usar armadura.', tip: 'Serve com qualquer arma.' },
  'dueling': { what: '+2 no dano com uma arma corpo a corpo em uma mão, sem outra arma.', tip: 'Bom para espada e escudo.' },
  'great-weapon-fighting': { what: 'Com a arma nas duas mãos, role de novo os dados de dano que derem 1 ou 2 (uma vez cada).', tip: 'Bom para espadão e machado grande.' },
  'protection': { what: 'Use a reação para dar desvantagem num ataque contra um aliado a até 5 ft de você.', tip: 'Precisa de escudo. Bom para proteger o grupo.' },
  'two-weapon-fighting': { what: 'O ataque da segunda arma também soma o modificador de atributo no dano.', tip: 'Bom para lutar com duas armas leves.' },
}

const ENEMIES: Record<string, OptionHelp> = {
  aberrations: { what: 'Seres estranhos, de fora da ordem natural, como aboleths.', tip: 'Idioma comum: Deep Speech' },
  beasts: { what: 'Animais comuns e gigantes: lobos, ursos, aranhas.', tip: 'Não falam' },
  celestials: { what: 'Seres dos planos do bem: anjos, pégasos, unicórnios.', tip: 'Idioma comum: Celestial' },
  constructs: { what: 'Coisas feitas e animadas por magia: golens, armaduras vivas.', tip: 'Quase nunca falam' },
  dragons: { what: 'Dragões verdadeiros e parentes, como wyverns.', tip: 'Idioma comum: Draconic' },
  elementals: { what: 'Seres de ar, terra, fogo e água, como gênios e gárgulas.', tip: 'Idioma comum: Primordial' },
  fey: { what: 'Povo das fadas e dos bosques: dríades, sprites, bruxas.', tip: 'Idioma comum: Sylvan' },
  fiends: { what: 'Demônios, diabos e outros seres dos planos do mal.', tip: 'Idiomas comuns: Abyssal e Infernal' },
  giants: { what: 'Gigantes, ogros, trolls e ettins.', tip: 'Idioma comum: Giant' },
  monstrosities: { what: 'Monstros que não são animais nem magia pura: mantícoras, basiliscos, mímicos.', tip: 'A maioria não fala' },
  oozes: { what: 'Gosmas e cubos gelatinosos, comuns em masmorras.', tip: 'Não falam' },
  plants: { what: 'Plantas e fungos que atacam: treants, arbustos vivos.', tip: 'Poucos falam' },
  undead: { what: 'Mortos que voltaram: zumbis, esqueletos, fantasmas, vampiros.', tip: 'Idiomas que conheciam em vida' },
  humanoids: { what: 'Povos como goblins, orcs e humanos. Você marca duas raças.', tip: 'O idioma depende da raça' },
}

const TERRAINS: Record<string, OptionHelp> = {
  arctic: { what: 'Neve, gelo e tundra.' },
  coast: { what: 'Praias, falésias e ilhas.' },
  desert: { what: 'Areia, rocha e calor.' },
  forest: { what: 'Bosques, selvas e matas fechadas.' },
  grassland: { what: 'Campos, planícies e savanas.' },
  mountain: { what: 'Picos, encostas e desfiladeiros.' },
  swamp: { what: 'Pântanos, brejos e charcos.' },
}

// Círculo da Terra: o que muda é a lista de magias (nível de druida: magias).
const LAND_SPELLS: Record<string, string> = {
  arctic: '3º: Hold Person, Spike Growth · 5º: Sleet Storm, Slow · 7º: Freedom of Movement, Ice Storm · 9º: Commune With Nature, Cone of Cold',
  coast: '3º: Mirror Image, Misty Step · 5º: Water Breathing, Water Walk · 7º: Control Water, Freedom of Movement · 9º: Conjure Elemental, Scrying',
  desert: '3º: Blur, Silence · 5º: Create Food and Water, Protection From Energy · 7º: Blight, Hallucinatory Terrain · 9º: Insect Plague, Wall of Stone',
  forest: '3º: Barkskin, Spider Climb · 5º: Call Lightning, Plant Growth · 7º: Divination, Freedom of Movement · 9º: Commune With Nature, Tree Stride',
  grassland: '3º: Invisibility, Pass Without Trace · 5º: Daylight, Haste · 7º: Divination, Freedom of Movement · 9º: Dream, Insect Plague',
  mountain: '3º: Spider Climb, Spike Growth · 5º: Lightning Bolt, Meld Into Stone · 7º: Stone Shape, Stoneskin · 9º: Passwall, Wall of Stone',
  swamp: '3º: Acid Arrow, Darkness · 5º: Water Walk, Stinking Cloud · 7º: Freedom of Movement, Locate Creature · 9º: Insect Plague, Scrying',
}

const DAMAGE: Record<string, string> = { acid: 'ácido', lightning: 'elétrico', fire: 'fogo', poison: 'veneno', cold: 'frio' }
const CONES = ['gold', 'green', 'red', 'silver', 'white'] // os outros sopram em linha
const DRAGONS: Record<string, string> = {
  black: 'acid', blue: 'lightning', brass: 'fire', bronze: 'lightning', copper: 'acid',
  gold: 'fire', green: 'poison', red: 'fire', silver: 'cold', white: 'cold',
}

const OPTIONS: Record<string, OptionHelp> = {
  // patrulheiro (caçador)
  'hunters-prey-colossus-slayer': { what: '+1d8 de dano, uma vez por turno, num alvo que já perdeu vida.', tip: 'Bom contra um inimigo forte.' },
  'hunters-prey-giant-killer': { what: 'Se uma criatura grande (Large ou maior) ao seu lado atacar você, revide com a reação.', tip: 'Bom contra gigantes e dragões.' },
  'hunters-prey-horde-breaker': { what: 'Uma vez por turno, ataque também outra criatura a até 5 ft da primeira.', tip: 'Bom contra grupos.' },
  'defensive-tactics-escape-the-horde': { what: 'Ataques de oportunidade contra você têm desvantagem.', tip: 'Bom para quem se move muito.' },
  'defensive-tactics-multiattack-defense': { what: 'Quem acertar você encontra +4 na sua CA no resto do turno.', tip: 'Bom contra quem ataca várias vezes.' },
  'defensive-tactics-steel-will': { what: 'Vantagem nos testes para não ficar amedrontado.', tip: 'Bom contra dragões e mortos-vivos.' },
  'multiattack-volley': { what: 'Com a ação, atire em todos a até 10 ft de um ponto. Uma munição por alvo.', tip: 'Para arco e besta.' },
  'multiattack-whirlwind-attack': { what: 'Com a ação, ataque corpo a corpo todos a até 5 ft de você.', tip: 'Para quem luta cercado.' },
  'superior-hunters-defense-evasion': { what: 'Em efeitos de área com teste de Destreza: nenhum dano se passar, metade se falhar.', tip: 'Bom contra sopros e bolas de fogo.' },
  'superior-hunters-defense-stand-against-the-tide': { what: 'Se um inimigo errar você no corpo a corpo, a reação joga o ataque em outra criatura.', tip: 'Bom quando há vários inimigos.' },
  'superior-hunters-defense-uncanny-dodge': { what: 'Use a reação para cortar pela metade o dano de um ataque que acertou.', tip: 'Serve contra qualquer atacante visível.' },
  // feiticeiro
  'metamagic-careful-spell': { what: 'Alguns aliados (até o seu modificador de Carisma) passam sozinhos no teste contra a magia.', tip: '1 ponto. Para magias de área perto do grupo.' },
  'metamagic-distant-spell': { what: 'Dobra o alcance. Magia de toque passa a alcançar 30 ft.', tip: '1 ponto' },
  'metamagic-empowered-spell': { what: 'Role de novo alguns dados de dano (até o seu modificador de Carisma).', tip: '1 ponto. Pode somar com outra metamagia.' },
  'metamagic-extended-spell': { what: 'Dobra a duração, até 24 horas.', tip: '1 ponto' },
  'metamagic-heightened-spell': { what: 'Um alvo tem desvantagem no primeiro teste contra a magia.', tip: '3 pontos. Para a magia que precisa funcionar.' },
  'metamagic-quickened-spell': { what: 'Uma magia de 1 ação sai como ação bônus.', tip: '2 pontos' },
  'metamagic-subtle-spell': { what: 'Conjure sem gestos nem palavras.', tip: '1 ponto. Bom em cenas sociais.' },
  'metamagic-twinned-spell': { what: 'Uma magia de um alvo só atinge também um segundo alvo.', tip: 'Custa o círculo da magia em pontos (truque: 1)' },
  // bruxo
  'pact-of-the-chain': { what: 'Um familiar especial (diabrete, pseudodragão…) que espiona e pode atacar no lugar de um ataque seu.', tip: 'Para explorar e investigar.' },
  'pact-of-the-blade': { what: 'Crie na mão uma arma corpo a corpo mágica, na forma que quiser. Você já sabe usá-la.', tip: 'Para lutar de perto.' },
  'pact-of-the-tome': { what: 'Um livro com três truques de qualquer classe.', tip: 'Para ter mais opções de magia.' },
}

export function optionHelp(ch: FeatureChoice, slug: string): OptionHelp | undefined {
  if (ch.kind === 'subclasses' || ch.kind === 'feats') return undefined
  if (ch.type === 'enemy') return ENEMIES[slug]
  if (ch.type === 'terrain') return TERRAINS[slug]
  const style = slug.match(/fighting-style-(.+)$/)
  if (style) return STYLES[style[1]]
  const land = slug.match(/^circle-of-the-land-(.+)$/)
  if (land && LAND_SPELLS[land[1]]) return { what: TERRAINS[land[1]].what, tip: LAND_SPELLS[land[1]] }
  const dragon = slug.match(/^(dragon-ancestor|draconic-ancestry)-([a-z]+)/)
  if (dragon && DRAGONS[dragon[2]]) {
    const type = DRAGONS[dragon[2]]
    if (dragon[1] === 'dragon-ancestor') return { what: `Tipo de dano: ${DAMAGE[type]}.` }
    const save = type === 'poison' || type === 'cold' ? 'Constituição' : 'Destreza'
    return { what: `Sopro e resistência: ${DAMAGE[type]}.`, tip: `${CONES.includes(dragon[2]) ? 'Cone de 15 ft' : 'Linha de 5 × 30 ft'}, teste de ${save}` }
  }
  return OPTIONS[slug]
}
