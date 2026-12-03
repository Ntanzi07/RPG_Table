# 0026 — Conteúdo do jogo em inglês; tradução vira camada depois

- **Status:** Aceita
- **Data:** 2026-12-01

## Contexto
O conteúdo estava misturado: o SRD em pt-BR (5e-database) traduz só parte das coisas
(raças, perícias, condições sim; classes, sub-raças, magias, monstros não) e o Pacote Nysara
foi escrito em português. No criador apareciam lado a lado "Halfling Errante da Fenda" e
"Lightfoot Halfling", "Anão" com "Hill Dwarf". O Nathan pediu tudo em inglês agora e um
tradutor depois.

## Opções consideradas
- **Conteúdo todo em inglês** (escolhida): Nysara reescrito (nomes, textos, slugs) e o app mostra
  `name`/`data` (inglês) em tudo, inclusive onde existe `name_pt`. Consistente; o tradutor futuro
  cobre tudo de uma vez.
- **Só nomes em inglês:** menos trabalho, mas textos pt ao lado de nomes en.
- **Só o Nysara:** raças do SRD continuariam em pt ("Anão" + "Grey Forge Dwarf").

## Decisão
- **Interface em português, conteúdo do jogo em inglês** (nomes e descrições de raças, classes,
  traços, recursos, magias, itens, monstros…).
- Pacote Nysara traduzido (glossário: Fenda = Rift, Brasa = Ember, Cinza = Ash; metros → pés como
  no SRD). Slugs novos derivados do nome em inglês.
- Migração `00011_nysara_english_slugs.sql` troca slugs antigos em `characters.subrace`,
  `characters.classes[].subclass` e regras da casa (`source='mesa'`) com o mesmo slug. As entradas
  antigas do compêndio somem sozinhas (`DeleteStaleEntries` na reimportação).
- Front: `displayName()` devolve `name`; `dataPt` deixou de ser usado. `name_pt`/`data_pt`
  **continuam no banco** e a busca ainda acha por eles ("anão" encontra Dwarf).

## Consequências
- Jogadores que não leem inglês dependem do tradutor (próxima ADR quando for feito). Ideia: tabela de
  traduções por `kind/slug` (nome + texto), preenchida aos poucos, com o `name_pt` do SRD como base,
  e um seletor de idioma do conteúdo.
- Teste `TestNysaraSubclassRules`: descrição mínima caiu de 40 para 30 caracteres (inglês é mais curto).
