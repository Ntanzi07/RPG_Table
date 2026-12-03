# 0030 — Painel da sessão do mestre (/mestre)

- **Status:** Aceita
- **Data:** 2026-12-03

## Contexto
Durante o jogo o mestre pulava entre telas: /mestre/jogo (heróis), /mestre/mapas (o que vai na mesa),
o controle do mapa (quem está conectado). Nathan pediu um painel só: escolher o cenário de roleplay
(só o fundo) ou o mapa de batalha, ver os personagens, subir de nível, quem está conectado e descanso
curto/longo quando os jogadores escolherem — "um dashboard de quem está na sessão".

## Opções consideradas
- **Subir de nível — mestre sobe direto** (escolhida): +1 nível na hora; PV máximos sobem pelo motor;
  o jogador ajusta as escolhas na ficha. Pronto agora, sem tela nova.
- **Subir de nível — mestre libera, jogador sobe numa tela guiada:** melhor experiência, mas exige a tela
  de subir de nível (ainda não existe). Fica para depois.
- **Lugar — o /mestre vira o painel** (escolhida) vs. rota nova separada: menos telas para lembrar.

## Decisão
- `/mestre` = painel da sessão. Heróis da campanha ativa no meio (cartão da antiga tela de jogo +
  conectado/fora, descanso curto/longo individual, nível e "Subir nível"); à direita: **Na mesa agora**
  (o que a mesa mostra, Controlar/Limpar, abas Cenários/Batalha com miniaturas — um clique põe na mesa),
  **Conectados** (pessoas e telas abertas, aviso se nenhuma tela da mesa) e atalhos de preparo. Descanso
  do grupo no topo. Ao vivo pelo WebSocket (`screen=jogo`). `/mestre/jogo` redireciona para `/mestre`.
- `POST /api/characters/{id}/level-up` (só mestre, corpo opcional `{class}` para multiclasse): regra pura
  `rules.LevelUp` (nível total máx. 20), transação com `FOR UPDATE`; herói ferido ganha nos PV atuais o
  mesmo tanto que o máximo subiu (PV cheios continuam cheios). Deixa `session.levelUp {class, from, to}`.
- Ficha do jogador mostra o aviso **Nível novo**: recursos que entraram, o que escolher (subclasse,
  aumento de atributo, truques/magias abaixo do limite), "Ajustar a ficha" e "Entendi"
  (`levelUpSeen` no PATCH de sessão apaga o aviso).
- Conectado = algum usuário online com o nome do dono da ficha (o mestre também pode ter herói).

## Consequências
- Subir de nível não tem "desfazer": errou, corrige em Editar (com confirmação antes de subir).
- Escolhas do nível novo ainda são no formulário de edição; a tela guiada de subir de nível segue no roadmap.
- Cenários e mapas de batalha são os mapas da campanha ativa (ADR 0018/0028); imagens do Mundo ainda não
  viram cenário direto (ideia: "mostrar na mesa" a partir do banner de um lugar).

## Atualização (2026-12-03, mesma sessão) — tela de subir de nível e cenários do Mundo
Nathan, depois de testar: o jogador não deve cair no formulário avançado ao subir de nível — **apagar o
formulário de vez** — e o cenário de roleplay deve ser um lugar já criado no Mundo, só a ilustração.

- **`/fichas/:id/subir-nivel`** (nova): relatório do que mudou (PV máx., proficiência, dados de vida,
  truques, magias preparadas/conhecidas, círculo máx., espaços — antes → depois pelo motor), os recursos
  novos da classe (se a subclasse entra agora atrasada, os recursos dela desde o nível dela também) e **só**
  as escolhas que o nível pede: subclasse (se devida e vazia), aumento de atributo (+1/+1 em
  `abilityAdjust`, aviso acima de 20), magias (o mesmo seletor do criador). "Concluir" grava a ficha
  (`PUT`) e manda `levelUpSeen`; "Depois" volta sem apagar o aviso. O aviso da ficha agora leva para cá
  ("Escolher e ver o que ganhei" / "Dispensar").
- **Formulário avançado apagado** (`CharacterFormPage.tsx`); `/fichas/:id/editar` redireciona para a
  ficha e o botão Editar saiu. Consequência: inventário, história e notas ficam sem tela de edição até
  existir edição direto na ficha (próxima parte sugerida).
- **Cenário = lugar do Mundo**: migração `00018_table_scene` põe `table_state.active_scene_id` (FK em
  `world_entries`, `ON DELETE SET NULL`); mapa e cenário se excluem (pôr um limpa o outro).
  `GET /api/table/scenes` (mestre) lista os **lugares da campanha ativa com imagem**;
  `PUT /api/table/active` aceita `{mapId}` ou `{sceneId}` (os dois nulos limpam). O WebSocket manda
  `scene {id, title, imageUrl}` — nunca o texto da entrada nem notas. `/mesa` com cenário = só a imagem,
  sem grade nem tokens. Lugar secreto pode ir para a mesa (o painel marca "· secreto"): mostrar a
  ilustração é decisão do mestre. Mapas enviados como "cenário" continuam aparecendo na mesma aba.
