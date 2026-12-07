# 0033 — Editar o personagem na tela de criar

- **Status:** Aceita (substitui a parte da ADR 0030 que redirecionava `/fichas/:id/editar` para a ficha)
- **Data:** 2026-12-07

## Contexto
Nathan pediu a edição "igual à de criar, dando controle para alterar tudo". Desde a ADR 0030 só dava para
mudar inventário e textos (ADR 0031) e subir de nível.

## Decisão
- `/fichas/:id/editar` abre o **mesmo criador** (`Wizard` com a prop `hero`), com a ficha dentro. Botão
  "Editar personagem" na ficha, para o dono e o mestre. **Salvar** fica em todos os passos.
- O que só existe numa ficha pronta (`wizard/editSteps.tsx`): outras classes (multiclasse), ajustes de
  atributo, proficiências/perícias/idiomas "fora da regra", notas, XP, PV máximos e bônus na CA à mão.
- **Equipamento** mostra o inventário e as moedas reais (`InventoryEditor`, o mesmo da ficha), não o
  equipamento inicial.
- **Sem rascunho** no navegador; sair com mudanças pergunta antes.
- **Salvar não desfaz o que os outros mudaram:** busca a ficha atual e envia só os campos que a pessoa
  mexeu por cima dela (`mergeEdits`). No mesmo campo, vale quem salvou por último.
- **PV:** se o máximo sobe, os PV atuais sobem junto (como no nível); se desce, são cortados no teto;
  quem está em 0 continua em 0 (`rules.AdjustHP`).
- Trocar de classe limpa perícias e magias (com multiclasse, as magias ficam).

## Junto: proficiências da subclasse
O SRD só descreve em texto o que o Domínio da Vida (armadura pesada) e o Colégio do Conhecimento (3
perícias no 3º nível) dão. Ficaram numa tabela em `rules/subclass.go`, usada pelo motor e pelo criador.
Perícias fixas de subclasses de Nysara agora entram no cálculo (antes eram ignoradas).
Escolhas que dividem opções (meio-elfo: classe + raça) viraram um quadro só: separadas, marcar numa
gastava a vaga da outra.

## Consequências
- O jogador pode mudar o próprio nível por aqui; o motor avisa, não bloqueia (ADR 0013).
- Com duas classes conjuradoras, o passo Magias só escolhe para a primeira.
