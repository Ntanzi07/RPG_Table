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

## Atualização 2026-12-01 (Design D2a)
- **Progressão da classe**: `GET /api/builder/progression?class=&subclass=` (`rules/progression.go`)
  devolve a tabela 1–20 — proficiência, recursos (SRD via `levels`, subclasse da mesa/Nysara com a
  descrição junto), colunas próprias da classe (fúria, ataque furtivo, espaços de magia…; só as que
  têm valor) e `subclassLevel`. O nível da subclasse saiu do front e vive em `rules.SubclassLevel`.
- **Subclasse no criador** só aparece se o nível ≥ nível da escolha; baixar o nível limpa a escolha.
  Escolher subclasse "depois" = tela de **subir de nível** (futura, do jogador).
- **Atributos**: valor base grande; embaixo, bônus da raça e o resultado (valor final + modificador).
- Testes: `TestProgressionFighterChampion`, `TestProgressionWizardNysara`.

## Atualização 2026-12-01 (Design D4a–D4d)
- Passos agora são 9: … Equipamento → **Magias** → Detalhes → Revisão. Magias usa os limites do motor
  (`rules/spells.go`); ✓ quando truques e magias chegam ao limite (ou a classe não conjura).
- Classe em cartões (ícone, papel, atributo principal, dado de vida, salvaguardas, armadura) + painel
  "No 1º nível"; retrato escolhido no passo Detalhes sobe depois de criar a ficha.

## Atualização 2026-12-02 (revisão de UX do criador)
- **Modo livre removido** do criador: `/fichas/nova/livre` redireciona para `/fichas/nova`. O formulário
  (`CharacterFormPage`) continua só para editar ficha existente.
- **Navegação**: linha do tempo dos passos no topo (bolinhas clicáveis, ✓ nos completos, barra de
  progresso); Voltar/Próximo numa barra fixa no rodapé (no celular, acima da navegação de baixo); no
  último passo o Próximo vira **Criar personagem** (a Revisão não tem mais botão próprio). Trocar de passo
  sobe a tela e põe o foco no título do passo (leitor de tela anuncia).
- **Raça**: raça e sub-raça em painéis com bônus, deslocamento, tamanho e **cada traço num cartão** com o
  texto do compêndio.
- **Classe**: "O que a classe dá" (PV no 1º e por nível, armaduras, armas, ferramentas, nº de perícias) e
  **resumo do nível escolhido** (bônus de proficiência, colunas da classe, espaços de magia, recursos novos
  nesse nível com descrição, e os que já vêm de antes) no lugar de "No 1º nível você ganha".
- **Equipamento e magias**: cartões com ícone (Game Icons pela categoria / escola) e a linha que importa
  (dano, CA, "seu ataque"); clicar abre uma janela de detalhes (`<dialog>` nativo: foco preso, Esc fecha e
  devolve o foco). Imagem própria por item/magia fica para depois.

## Atualização 2026-12-03 (subtela da classe + revisão no celular)
- **Classe virou dois momentos**: o passo Classe só mostra os cartões; escolher um leva direto à subtela
  **Nível e subclasse** (classe escolhida com "Trocar classe", nível, subclasse quando o nível alcança,
  resumo do nível, o que a classe dá e a tabela). Nathan preferiu subtela a encolher as outras classes.
- Na linha do tempo a subtela é uma bolinha menor e tracejada entre Classe e Atributos; ela herda o
  número do passo de cima (continuam 9 passos). ✓ quando a subclasse foi escolhida ou ainda não é hora.
- Rascunho antigo (sem `v: 2`) a partir do passo 2 anda um passo para frente ao carregar.
- **Revisão no celular**: a grade de uma coluna (`1fr`) crescia até a largura mínima da tabela de ataques
  (871px). Agora `minmax(0, 1fr)` no `.editor` e no `.sheet-cols` (vale para a ficha também); na
  revisão no celular o painel lateral some e os atributos/CA/PV vêm em cima.

## Atualização 2026-12-03 (celular: botão do personagem, magias em duas telas, classes compactas)
- **Roteiro dos passos** saiu do componente para `wizard/flow.ts` (funções puras): lista de passos com
  `parent` (subtela), quais estão visíveis, numeração, próximo/anterior e ✓. O rascunho agora guarda o
  **nome** do passo (rascunhos antigos com número são convertidos).
- **Magias ⇢ Truques**: duas telas (`SpellPicker` ganhou `scope`: só truques / só círculo 1+; a ficha
  continua com tudo). Cada uma **some** se a classe não tem o que escolher neste nível (ex.: guerreiro,
  paladino no 1º); com as duas fora, o criador tem 8 passos. Se o passo pedido some, mostra o seguinte
  (derivado no render, sem efeito). Se só Truques existe, ela vira passo normal.
- **Celular (≤900px)**: o painel lateral sai; um botão flutuante no canto de cima (CA · PV) abre a janela
  com os números, e o Recomeçar vai para dentro dela (não cabia junto no cabeçalho de 375px). Na Revisão
  o botão some: ela já mostra tudo.
- **Classes no celular (≤767px)**: 2 colunas só com ícone, nome e papel; tocar escolhe e abre o cartão
  (linha inteira, com os detalhes) e "Continuar com X" leva à subtela. No desktop, escolher continua
  avançando sozinho. Hook novo `lib/useMedia.ts`.
