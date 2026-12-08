# 0038 — Escolhas dos recursos de classe e raça

- **Status:** Aceita (complementa as ADRs 0013, 0015 e 0030)
- **Data:** 2026-12-07

## Contexto
A ficha mostrava o texto do recurso ("Favored Enemy: choose a type…"), mas não deixava escolher nem guardava o que
foi escolhido. Nathan pediu as escolhas de cada classe, como no livro, ao criar e ao subir de nível.

## Decisão
- **A ficha guarda só o que foi marcado:** `choices.features` = slug do recurso → opções. Fica no JSONB `choices`,
  sem migração.
- **As opções saem dos dados** (`feature_specific` do SRD), em `rules/choices.go`: estilo de luta, especialização,
  inimigo (com raças e idioma), terreno, metamagia, pacto, invocações com pré-requisitos, ancestral, terra do druida,
  opções do Hunter, ancestral do draconato, truque e idioma do alto elfo.
- **Tabelas pequenas para o que o SRD só diz em texto:** magias por recurso (segredos mágicos, arcano místico, tomo,
  maestria) e efeitos em números (`rules/effects.go`).
- **Aumento de atributo também é escolha** (+1/+1, +2 ou talento). `abilityAdjust` fica para o que o mestre der.
- **Pendência não é erro:** `computed.choices[].done` alimenta o quadro "Falta escolher". Opção que não vale vira aviso
  e não conta.
- **Efeitos calculados:** especialização (dobro), Defense, Archery, Dueling, defesa sem armadura (bárbaro, monge,
  dracônico), PV a mais (Dwarven Toughness, Draconic Resilience), magias do Círculo da Terra.
- **Criador:** a escolha aparece no cartão do recurso e no passo novo "Escolhas". "Equipamento" foi para depois dele.

## Consequências
- Ficha antiga que pôs o aumento de nível em `abilityAdjust` mostra o aumento como pendente: tirar de lá e escolher.
- Talentos e o recurso do antecedente aparecem como texto; o motor não soma os números deles.
- Dueling soma sempre em arma de uma mão; com duas armas, o jogador desconta.
- Recurso de subclasse escrito dentro da própria subclasse passou a poder pedir escolha na ADR 0041, e o motor passou a
  somar os números dos talentos.
