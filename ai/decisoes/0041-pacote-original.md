# 0041 — Pacote Original e Common Pack

- **Status:** Aceita (renomeia o pacote da ADR 0024; completa a ADR 0038)
- **Data:** 2026-12-07

## Contexto
O SRD traz uma subclasse por classe, um talento e deixa de fora parte dos monstros. Nathan quer o jogo completo, com
nomes, dados e dano parecidos. A ADR 0012 continua valendo e o repositório é público: mecânica sim, texto do livro não.
Ele também pediu para não chamar mais de "Pacote Nysara", e sim Common Pack, com tudo dele agrupado.

## Decisão
- **Common Pack** (`common`): o antigo Pacote Nysara inteiro (antecedentes, sub-raças, traços, subclasses). O mundo e a
  campanha Nysara continuam com o nome deles.
- **Pacote Original** (`original`): só o que é novo. 28 subclasses, 41 talentos e 48 monstros, escritos por nós. Criatura
  que é marca registrada foi reinventada com outro nome. Os PDFs dos livros não foram usados.
- **Escolhas nos dados:** recurso de subclasse e talento podem ter `choices` (tipo, quantas, opções, nível mínimo, total
  por nível). Vale também para JSON novo, sem mexer no motor.
- **Talento conta na ficha:** atributo, proficiências, PV por nível, iniciativa, deslocamento, percepção passiva e
  salvaguarda. O resto é texto.
- **Conjurador de um terço:** `spellcasting: {ability, list}` na subclasse (Spellblade e Mystic Cutpurse, lista de mago).
- **Bruxo:** as magias do patrono entram na lista para aprender e gastam vaga. Antes vinham de graça.

## Consequências
- Migração 00025: troca `nysara` por `common` nas entradas e nas campanhas, e liga o Pacote Original em todas.
- Bruxo já criado perde as magias do patrono que tinha de graça: escolher as que quiser na aba Magias.
- O pré-requisito do talento é texto; o app não confere.
- O ND dos monstros foi estimado, não testado em mesa.
- As opções escolhidas (táticas, disciplinas) não gastam dados na ficha: o jogador controla.

## Formato de uma escolha
```json
{"key": "tactics", "type": "feature", "choose": 3, "choose_at": {"7": 5}, "options": [{"index": "x", "name": "X", "desc": "…", "level": 6}]}
```
Tipos: `feature`, `skill`, `language`, `proficiency`, `spell` (com `spells: {class, min, max}`) e `increase`.
