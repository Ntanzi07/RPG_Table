# 0044 — Combate no mapa: PV dos monstros e iniciativa

- **Status:** Aceita
- **Data:** 2026-12-07

## Contexto
A tela única do mestre (ADR 0043) não dava para conduzir um combate inteiro: monstro no mapa sem PV e sem ordem de turno.

## Decisão
- **Tudo mora no token e no mapa** (migração 00027): `map_tokens.hp_current/hp_max/initiative`, `maps.combat_round` (0 = sem
  combate) e `maps.turn_token_id`. Cada mapa tem o seu combate; trocar de mapa não perde o outro.
- **PV do monstro:** o máximo vem do compêndio; `hp_max` só quando o mestre define (monstro sem PV na ficha). O herói
  continua com os PV da ficha, e a barra do token usa a mesma ação dela.
- **Iniciativa:** o jogador rola o dado dele e o mestre digita; os monstros o servidor rola (d20 + Destreza). Também dá
  para rolar um por um. Empate: herói antes de monstro, depois quem entrou antes no mapa.
- **Turno no servidor** (`POST /api/maps/{id}/combat`: roll, start, next, prev, end). Monstro com 0 PV é pulado e ganha um X;
  se quem tem a vez sai do mapa, a vez passa. Encerrar apaga as iniciativas e mantém os PV.
- **A mesa vê** a rodada, a ordem e de quem é a vez, mas só de quem ela enxerga: oculto ou na névoa não aparece nem na
  vez dele. PV e bônus dos monstros nunca saem para os jogadores; o X de caído, sim.
- Névoa e Grade viraram uma aba só, **Mapa**, para abrir lugar ao Combate.

## Consequências
- Herói com 0 PV continua na ordem (testes contra a morte) e não ganha X no mapa.
- Monstro ainda não tem condições.
