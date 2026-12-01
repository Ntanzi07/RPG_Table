# 0020 — Tokens e régua de distância

- **Status:** Aceita
- **Data:** 2026-11-30

## Decisões
- **Tabela `map_tokens`** (migração `00008`), não o JSON `maps.state`: FK para a ficha
  (`character_id ON DELETE CASCADE` — nome e foto vêm da ficha, sempre atuais), FK para o mapa
  (cascade), mover = `UPDATE` de uma linha. `kind`: `character` | `monster` | `marker`.
- **Posição em quadrados** (`col`, `row` = canto superior esquerdo), não pixels: recalibrar o
  grid não tira ninguém do lugar; distância vira conta de inteiros. `col/row = -1` existe
  (faixa antes do deslocamento do grid). Validação no servidor (`inBounds`).
- **Tamanho em quadrados** vindo do compêndio (`data.size`: Médio/Pequeno/Miúdo 1, Grande 2,
  Enorme 3, Colossal 4); editável (1–6). Monstros repetidos numerados: "Goblin", "Goblin 2"...
- **Distância** (`web/src/components/map/geometry.ts`): regra do mapa —
  `5e`: `max(dx, dy)`; `alt` (5-10-5): `max + ⌊min/2⌋`; × `feet_per_cell`. Também em metros (× 0,3).
- **Movimento = mesmo padrão da ADR 0019**: durante o arraste o mestre manda `drag {tokenId, to}`
  pelo WS **só quando muda de quadrado** (sem throttle); a mesa desenha o token no quadrado
  atual + régua (linha e distância). Ao soltar: `PATCH /api/tokens/{id}` grava e
  `publishTable` manda o estado novo (que apaga os fantasmas). Controle do mestre com
  **atualização otimista** (TanStack `onMutate` + rollback no erro).
- **Ocultos** (`hidden`): o mestre vê meio transparente com borda tracejada; a mesa **não
  recebe** (nem no `table`, nem no `drag`). `tableState.forViewer(master)` + broadcast filtrado
  por papel — o mesmo mecanismo que a névoa (Parte 12) vai usar.
- Mudanças na ficha (nome, foto, apagar) chamam `publishTable` — o token na mesa acompanha.
- Rotas (mestre): `POST /api/maps/{id}/tokens`, `PATCH|DELETE /api/tokens/{id}` (devolvem a
  lista nova de tokens do mapa). `GET /api/maps/{id}` e `GET /api/table` incluem `tokens`.
- Front: `TokenLayer` (Konva: foto recortada em círculo ou iniciais, nome, seleção, encaixe no
  grid), `TokenPanel` (colocar personagem/monstro/marcador no centro da visão; editar,
  ocultar, remover). Painel lateral do controle rola sozinho (mapa fica na tela).

## Fora do escopo (ideias)
- Jogador mover o próprio token pelo celular (precisa de dono do token + permissão no WS).
- PV/condições no token; régua livre (medir sem mover); iniciativa.

## Bugs/armadilhas
- O tipo `Pick` local escondeu o `Pick<>` do TS de novo (`TokenPatch` escrito por extenso).
- Teste: checkbox controlado + `onMutate` assíncrono → o Playwright via o estado antigo.
