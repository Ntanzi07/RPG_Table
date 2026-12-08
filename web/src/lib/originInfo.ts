// Antecedentes e tendências explicados na hora de escolher (ADR 0045). Texto nosso, em
// português. Antecedente criado pela mesa, sem entrada aqui: vale a descrição do compêndio.

// who = quem a pessoa era; perk = o que o recurso do antecedente permite, em uma frase.
export const BACKGROUND_INFO: Record<string, { who: string; perk: string }> = {
  acolyte: { who: 'Serviu num templo e conhece os ritos da sua fé.', perk: 'Templos da sua fé acolhem e curam você e o grupo.' },
  thief: { who: 'Viveu de furtos e mercadoria roubada. Conhece o submundo.', perk: 'Um contato no crime leva recados e compra o que ninguém mais compraria.' },
  burgher: { who: 'Comerciante ou artesão, membro de uma guilda da cidade.', perk: 'A guilda dá teto e comida, defende você na justiça e abre portas.' },
  soldier: { who: 'Lutou num exército, numa guarda ou numa companhia mercenária.', perk: 'Soldados aliados respeitam a sua patente e emprestam cavalos e equipamento simples.' },
  scholar: { who: 'Passou anos entre livros, mestres e manuscritos.', perk: 'Quando não sabe algo, você sabe onde ou com quem descobrir.' },
  noble: { who: 'Nasceu numa família com terras, título e deveres.', perk: 'A alta sociedade recebe você, e nobres locais concedem audiência.' },
  hermit: { who: 'Viveu isolado por anos, em busca de uma resposta.', perk: 'Você descobriu um segredo só seu. Combine com o mestre qual é.' },
  sailor: { who: 'Trabalhou anos em navios, entre portos e tempestades.', perk: 'Viagem de barco de graça para o grupo, em troca de ajuda a bordo.' },
  urchin: { who: 'Cresceu só, nas ruas de uma cidade grande.', perk: 'Fora de combate, o grupo cruza cidades na metade do tempo.' },
  entertainer: { who: 'Ganhou a vida em palcos, tavernas e feiras.', perk: 'Sempre há onde se apresentar em troca de cama e comida.' },
  outlander: { who: 'Cresceu longe das cidades, caçando e seguindo trilhas.', perk: 'Você não esquece mapas e acha comida e água para você e mais cinco.' },
  charlatan: { who: 'Viveu de golpes: poções falsas, títulos inventados, jogos viciados.', perk: 'Você tem uma segunda identidade pronta e sabe falsificar documentos.' },
  villager: { who: 'Veio de uma aldeia e um dia defendeu a sua gente.', perk: 'Gente simples esconde e alimenta o grupo, se não arriscar a própria vida.' },
}

// Na ordem da grade 3 × 3: linhas bom/neutro/mau, colunas leal/neutro/caótico.
export const ALIGNMENTS: { slug: string; name: string; en: string; desc: string }[] = [
  { slug: 'lawful-good', name: 'Leal e bom', en: 'Lawful Good', desc: 'Faz o bem seguindo regras e cumprindo a palavra.' },
  { slug: 'neutral-good', name: 'Neutro e bom', en: 'Neutral Good', desc: 'Ajuda quem precisa, com ou sem regras.' },
  { slug: 'chaotic-good', name: 'Caótico e bom', en: 'Chaotic Good', desc: 'Segue a própria consciência e quebra regras injustas.' },
  { slug: 'lawful-neutral', name: 'Leal e neutro', en: 'Lawful Neutral', desc: 'A lei, a tradição ou um código vem primeiro.' },
  { slug: 'neutral', name: 'Neutro', en: 'Neutral', desc: 'Não toma partido. Decide caso a caso.' },
  { slug: 'chaotic-neutral', name: 'Caótico e neutro', en: 'Chaotic Neutral', desc: 'A própria liberdade acima de tudo.' },
  { slug: 'lawful-evil', name: 'Leal e mau', en: 'Lawful Evil', desc: 'Toma o que quer com método, usando as regras a seu favor.' },
  { slug: 'neutral-evil', name: 'Neutro e mau', en: 'Neutral Evil', desc: 'Pensa só em si e faz o que der para fazer impune.' },
  { slug: 'chaotic-evil', name: 'Caótico e mau', en: 'Chaotic Evil', desc: 'Destrói por raiva, ganância ou prazer.' },
]

// A ficha guarda o slug (criador) ou um texto livre (aba História): os dois viram nome.
export function findAlignment(value: string) {
  const v = value.trim().toLowerCase()
  return ALIGNMENTS.find((a) => a.slug === v || a.name.toLowerCase() === v || a.en.toLowerCase() === v)
}
export const alignmentName = (value: string) => findAlignment(value)?.name ?? value
