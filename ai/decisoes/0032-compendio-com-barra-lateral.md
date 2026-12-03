# 0032 — Compêndio com barra de tipos e subtipos

- **Status:** Aceita
- **Data:** 2026-12-03

## Contexto
O compêndio tinha chips de tipo no topo, um "Outros tipos" num select e filtros por tipo. Nathan pediu
"a mesma ideia" do menu da campanha (ADR 0029): à esquerda os tipos (condições, equipamentos…) e os
subtipos — espadas, magias de cura, de fogo, dragões, humanos. Os dados não traziam boa parte disso:
equipamento só tinha "Weapon/Armor"; magia não tem "fogo" nem "cura" (só a escola).

## Opções consideradas (escolhas do Nathan)
- Magias: **efeito + escola** (escolhida) vs só efeito vs só escola. Efeito na barra; escola, círculo e
  classe seguem como filtros em cima da lista.
- Subtipos: **árvore na barra** (escolhida) vs chips em cima da lista.

## Decisão
- **Meta novo** (`compendium/meta.go`, `importerVersion` 6 → reimporta tudo na próxima subida da API):
  - magias: `effects` = tipos de dano citados no texto ("fire damage") + `healing` (campo
    `heal_at_slot_level` ou "regains … hit points", ignorando "can't regain"). **Aproximado**: tirado do
    texto; testado em `meta_test.go`.
  - equipamento: `sub` = "Martial Melee", "Light Armor", "Standard Gear", "Artisan's Tools"…
  - monstro: `subtype` ("human", "goblinoid", "devil"…), minúsculo.
  - item mágico: "Wondrous Items" e "Wondrous Item" viram um só.
- Filtros/facetas (`filters.go`): `effect` (magias), `subtype` (monstros), `category` (itens mágicos),
  `sub` e `category` (equipamento).
- Tela: `/compendio` com a barra à esquerda (`CompendiumNav`), grupos **Jogo / Personagem / Regras**
  (tipo novo cai em "Outros"), contagem em cada um. O tipo escolhido abre os subtipos embaixo, tracejado:
  magias por efeito (Cura primeiro), monstros por tipo, equipamento por subcategoria agrupada (Armas,
  Armaduras, Aventura, Ferramentas, Montarias e veículos), itens mágicos por categoria. Rótulos da
  navegação em português (`lib/compendiumNav.ts`); o conteúdo segue em inglês (ADR 0026). Tudo na URL
  (`?kind=spells&effect=fire`). O subtipo de humanoide (human…) é um select "Subtipo" nos filtros.
- Celular: tipos numa faixa que rola para o lado e subtipos numa segunda faixa; o escolhido fica à vista.

## Consequências
- Conteúdo da mesa (cadastrado pelo mestre) só ganha o meta novo quando for salvo de novo.
- "Fogo" inclui magia que só cita fire damage de passagem; o número é guia, não regra.
