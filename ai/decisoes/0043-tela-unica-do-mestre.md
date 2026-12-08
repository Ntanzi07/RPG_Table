# 0043 — Tela única do mestre

- **Status:** Aceita
- **Data:** 2026-12-07
- **Muda:** ADR 0030 (painel da sessão)

## Contexto
Na batalha o mestre pulava entre `/mestre` (heróis, o que está na mesa) e `/mestre/mapas/:id` (tokens, grade, névoa).
Nathan pediu juntar a sessão, o controle da partida e a grade, pondo jogador e monstro no mesmo lugar.

## Decisão
- **`/mestre` = palco + painel.** O palco mostra o que está na mesa: mapa de batalha com as ferramentas, cenário ou mesa
  vazia. O painel tem abas: Grupo, Criaturas, Grade, Névoa, Mesa. Sem mapa de batalha, só Grupo e Mesa.
- **Uma peça só** (`MapWorkspace`) para jogar e para preparar. `/mestre/mapas/:id` ficou para o mapa fora da mesa; se ele
  já está na mesa, redireciona para `/mestre`. "Mostrar na mesa" salva antes o ajuste de grade pendente.
- **Pôr no mapa = escolher e clicar no quadrado.** Antes o token nascia no centro e o limite de deslocamento atrapalhava
  levá-lo ao lugar. Monstro repete (cada clique põe mais um); o grupo entra junto em quadrados livres. "Pôr no centro"
  serve para o teclado. "Oculto da mesa" vale para o que entrar em seguida.
- **Escolher um herói no mapa** abre a aba Grupo no cartão dele. A **ficha do monstro** abre por cima do mapa.
- "Ver como a mesa" vale também sem névoa (esconde os ocultos).
- Com "Mesa me segue" ligado, achar um token pela lista não move a câmera: a TV iria até um monstro oculto.
- No celular o mapa fica em cima e o painel embaixo; zoom por botões, e o toque põe token e desenha névoa.

## Consequências
- Só front: nenhuma rota nem migração nova.
- Trocar o que está na mesa descarta ajuste de grade não salvo do mapa que saiu.
- PV dos monstros e iniciativa vieram logo depois, no ADR 0044 (que também juntou Grade e Névoa na aba Mapa).
