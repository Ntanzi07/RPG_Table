# 0015 — Criador de ficha guiado (wizard)

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
O Nathan quer "facilitar a criação das fichas: selecionou uma coisa, já auto-seleciona outra".
O SRD descreve escolhas com estruturas aninhadas e inconsistentes (options_array,
equipment_category, multiple, choice dentro de choice; `proficiency_choices` é LISTA em
classes e OBJETO em traços).

## Decisões
- **Backend normaliza as escolhas**: `GET /api/builder/options?race=&subrace=&class=&background=`
  (`server/internal/rules/builder.go`). Devolve formato simples: `Pick` (escolha N; `target` =
  skills | proficiencies | languages), `AbilityPick` (bônus racial à escolha), equipamento inicial
  em `fixed` + `choices` → `alternatives` → `slots` (item fixo ou "escolha N da categoria"),
  ouro do antecedente, perícias já concedidas. Itens marcados `equip` (armadura/escudo/arma).
  Coerente com ADR 0013 (regras em Go, testadas).
- **Novas escolhas na ficha**: `choices` = `{raceAbilities, proficiencies, languages}`
  (migração `00005`). O motor aplica e valida (avisos, não bloqueio).
- **Front** (`web/src/pages/characters/wizard/`): 8 passos — Raça, Classe, Atributos,
  Antecedente, Perícias e escolhas, Equipamento, Detalhes, Revisão. Navegação livre entre passos
  (✓ indica, não bloqueia). Preview lateral do motor o tempo todo.
  - Atributos: compra de pontos com +/− (não deixa passar de 27), conjunto padrão com selects
    que bloqueiam valores já usados, rolagem com campos livres.
  - Perícias: limita ao "escolha N"; concedidas pela raça/antecedente aparecem marcadas e travadas.
  - Equipamento: inventário DERIVADO das escolhas (`equipment.ts`, função pura) — trocar a classe
    descarta as escolhas antigas automaticamente.
  - **Rascunho em localStorage** (try/catch): recarregar a página não perde o personagem.
- Rotas: `/fichas/nova` = assistente; `/fichas/nova/livre` = formulário livre (modo avançado);
  editar continua no formulário livre.
- Preview (`POST /api/characters/preview`) **não exige nome** (no assistente o nome vem no fim).

## Bugs encontrados nesta parte
- **Traços sumiam em silêncio**: `proficiency_choices` dos traços é objeto; o struct esperava lista,
  o Unmarshal falhava e `get` devolvia "não encontrado". Afetava o anão (Proficiência em
  Ferramentas) e o meio-elfo (Versatilidade em Perícias). Correções: tipo certo; `get` agora LOGA
  erro de decodificação; teste `TestAllRuleDataDecodes` decodifica todo o SRD contra os structs.
- Preview exigia nome → o cálculo ao vivo nunca rodava no assistente (pego no teste no navegador).

## Limitações
- Ouro inicial alternativo (rolar riqueza em vez do equipamento) não oferecido.
- Multiclasse ainda não tem passo no assistente.
- Textos das opções vêm do SRD em inglês ("Choose two skills from...").
