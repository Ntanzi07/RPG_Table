# 0024 — Pacote Nysara (sub-raças e subclasses originais)

- **Status:** Aceita (desde a ADR 0041 o pacote se chama **Common Pack**, fonte `common`)
- **Data:** 2026-11-30

## Contexto
O SRD só tem 4 sub-raças e 1 subclasse por classe: pouca escolha para os jogadores. Nathan pediu
"algo parecido com D&D, com as nossas diferenças" (ADR 0012: mecânica sim, texto do livro não;
nomes e lore próprios; clima de Nysara Hell = **um inferno nascido de uma Fenda entre dimensões**).
Escolhas dele: sub-raças + subclasses (não raças/classes novas), **3 subclasses por classe**,
pacote **no código** (versionado no git).

## Decisões
- **Fonte embutida `nysara`** (`server/internal/compendium/nysara/*.json`), cada arquivo
  `{"kind", "entries"}` no formato do 5e-database. Importada no início (`ImportNysara`) por
  hash, como SRD/Open5e; slug repetido é erro. Título: "Pacote Nysara (conteúdo original da mesa)".
  Ajuste local pelo app = entrada da mesa com o mesmo slug (ADR 0016).
- **Conteúdo**: 18 sub-raças (2 por raça), 21 traços, 36 subclasses (3 por classe), 157
  recursos; textos, nomes e mecânicas **originais** (nada copiado de livros fora do SRD);
  catálogo legível em `docs/pacote-nysara.md`.
- **Equilíbrio**:
  - raças com sub-raça no SRD (anão, elfo, halfling, gnomo): +1 num atributo + 1–2 traços;
  - raças sem sub-raça (draconato, meio-elfo, meio-orc, humano, tiferino): **linhagens leves**,
    1 traço pequeno e **sem** bônus de atributo (não deixar a raça mais forte);
  - subclasses nos níveis exatos de cada classe (PHB 2014); números calibrados pelos do SRD
    (dano extra 1d6–1d8 por turno, CDs 8 + prof + atributo, usos por bônus de proficiência
    ou modificador); magias de domínio/juramento/patrono só do SRD.
  - Subclasses que precisariam de conjuração de 1/3 (estilo Cavaleiro Místico) foram
    evitadas: o motor não calcula espaços de subclasse.
- **Motor** (vale também para o SRD): subclasse pode dar `proficiencies` (entram na ficha) e
  `spells` com pré-requisito "classe-N" → `Spellcasting.subclassSpells` (slug + nome) só das
  liberadas no nível atual.
- **Telas**: página de raça/classe lista sub-raças/subclasses de **todas as fontes** (via meta);
  tela própria de sub-raça (traços com descrição); subclasse mostra proficiências e magias por
  nível; ficha mostra "Sempre preparadas (subclasse)"; criador guiado diz em que nível a classe
  escolhe a subclasse e avisa se ainda não pode.
- **Os JSONs são a fonte de verdade.** `go test ./internal/rules/` (TestNysara*) confere
  níveis de subclasse por classe, magias (existem e círculo certo), proficiências, referências
  de raça/classe/traço e que tudo decodifica no motor. Testado com mutação (nível e magia
  errados → falha).

## Consequências
- Mais 75 entradas no compêndio; nenhuma migração.
- Muitos traços continuam só texto (como no SRD): resistências, usos por descanso etc. não são
  automatizados.
- Nomes das magias aparecem em inglês (o SRD em pt-BR não tem magias).

## Atualização 2026-12-02 — antecedentes
- `backgrounds.json`: 12 antecedentes originais (em inglês, ADR 0026), molde do Livro do Jogador:
  2 perícias + 2 entre ferramentas/idiomas, equipamento, ouro, traço narrativo.
- Motor e criador passaram a ler `proficiency_choices` também no antecedente (escolha de ferramenta).
- Meta de antecedentes com as perícias (cartão do criador); `importerVersion` 5.
- Teste `TestNysaraBackgrounds` (referências, 2+2, escolhas no criador, ferramenta na ficha).

## Atualização 2026-12-02 (2) — antecedentes clássicos
- A pedido do Nathan ("nada muito viajado, meio D&D"), os 12 antecedentes viraram os clássicos com nomes
  simples: Thief, Burgher, Soldier, Scholar, Noble, Hermit, Sailor, Urchin, Entertainer, Outlander,
  Charlatan, Villager (texto próprio, mecânica do molde do livro). Migração `00015` troca os slugs antigos
  1:1 em fichas e regras da casa.
- Próximo: sub-raças "inspiradas" (as conhecidas do D&D com nomes trocados) no lugar das de Nysara.

## Atualização 2026-12-02 (3) — sub-raças inspiradas
- As 18 sub-raças/linhagens temáticas saíram. Entraram as 5 conhecidas que o SRD não tem, com nomes trocados:
  Stoneborn Dwarf (FOR+2, armadura leve/média), Sylvan Elf (SAB+1, 35 ft, Elf Weapon Training do SRD,
  Wild Veil), Shadow Elf (CAR+1, visão 120 ft, sensibilidade à luz, magia, armas), Sturdyfoot Halfling
  (CON+1, resistência a veneno), Woodland Gnome (DES+1, ilusão menor, falar com bestas pequenas).
- Raças sem sub-raça no D&D (draconato, meio-elfo, meio-orc, humano, tiferino) ficam sem linhagem.
- Motor: sub-raça com `speed` substitui o deslocamento da raça. Migração `00016` leva fichas para a
  equivalente (mesmo atributo) ou para "sem sub-raça".
