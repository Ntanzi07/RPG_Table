# 0048 — Auxílios do mestre na sessão

- **Status:** Aceita (complementa 0019, 0043 e 0044)
- **Data:** 2026-12-08

## Contexto
Na sessão, tudo que o mestre fazia no mapa aparecia na mesa na hora, e um clique na lista de mapas já mostrava o mapa. O
Nathan pediu um meio-termo para montar sem que vejam, e os inventários e o "subir nível" à mão.

## Decisão
- **Bastidores** (`/mestre?mapa=id`): o palco abre outro mapa e a mesa continua como está. Na aba Mesa, clicar num mapa de
  batalha abre nos bastidores; "Mostrar na mesa" é outro botão. "Tirar da mesa" deixa o mapa aberto nos bastidores.
  `/mestre/mapas/:id` virou redirecionamento para cá.
- **Congelar a mesa**: para mexer no mapa que já está na mesa. O servidor guarda o que os jogadores viam
  (`campaigns.frozen_table`, já filtrado) e só manda isso, por REST e WS, até o mestre soltar; câmera e arraste também param.
  No banco, para um reinício não mostrar nada antes da hora. Mostrar outra coisa na mesa descongela.
- **A tela da mesa vê como jogador**, mesmo aberta com a conta do mestre. Antes ela recebia os tokens ocultos.
- **Ficha numa janela** (`HeroDialog`), com as partes da página da ficha: inventário (editável), combate, magias, perícias e
  recursos. Abre pelo cartão do herói e pela barra do token.
- **Nível à vista** no cartão, e "Subir o grupo de nível". O cartão também mostra percepção passiva, deslocamento, CD e espaços.
- **Aba Notas**: bloco da campanha que se salva sozinho (`campaigns.session_notes`) e as notas secretas do lugar ligado ao
  mapa, ou do cenário.

## Consequências
- Com a mesa congelada, PV e turnos também param na TV; a ficha do jogador continua ao vivo.
- Notas abertas em dois aparelhos ao mesmo tempo: vale o último texto salvo.
- Multiclasse: subir pela sessão continua subindo a primeira classe.
