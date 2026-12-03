# 0018 — Mapas: imagem, grid, câmera da mesa

- **Status:** Aceita
- **Data:** 2026-11-29

## Decisões
- **Tabela `maps`** (migração `00007`): imagem, dimensões, grid (`grid_size`, `grid_offset_x/y`,
  `show_grid`), `feet_per_cell` (5), `diagonal` (`5e` = toda diagonal conta 1; `alt` = 5-10-5),
  `view` (câmera da mesa: `{cx, cy, zoom}`, **por mapa**), `state` (JSONB reservado para tokens e
  névoa, Partes 11–12).
- **Mapa ativo** em `table_state`: tabela de UMA linha (`CHECK (id = 1)`), FK com
  `ON DELETE SET NULL` (apagar o mapa ativo deixa a mesa vazia).
- **Upload**: mesmo `uploads.Store` das fotos com limite próprio (`WithLimit(25 MB)`).
  **Dimensões lidas pelo servidor** (`image.DecodeConfig` — PNG/JPEG/GIF); WEBP usa as do
  navegador como reserva. Deslocamento do grid normalizado (`mod` tamanho).
- **`zoom = 0` = "mapa inteiro"**: cada tela calcula o encaixe pelo próprio tamanho.
- **Front com react-konva** (`web/src/components/map/MapStage.tsx`): imagem + grid num único
  `Shape` (`sceneFunc`, `strokeScaleEnabled=false` — linha fina em qualquer zoom); zoom na roda
  mantendo o ponto sob o ponteiro; arrastar move. Mesmo componente no controle do mestre
  (interativo) e na `/mesa` (só exibe). Tokens/névoa entram como camadas (`children`).
- **Calibrar o grid**: slider/números + "🎯 alinhar pelo clique" num cruzamento do grid desenhado
  (deslocamento = posição mod tamanho).
- **Mesa provisória com polling** (`refetchInterval` 2 s) — substituído por WebSocket na Parte 10.
- Rotas: `GET/POST /api/maps`, `GET/PUT/DELETE /api/maps/{id}`, `PUT /api/maps/{id}/view`,
  `PUT /api/table/active` (mestre); `GET /api/table` (todos).

## Bugs encontrados
- `t.active_map_id = m.id` dá **NULL** (não false) sem mapa ativo → erro ao ler no Go.
  Corrigido com `IS NOT DISTINCT FROM`. Pego pelo teste no navegador (no curl havia mapa ativo).
- O tipo `Pick` do criador guiado escondia o `Pick<>` do TypeScript.

## Limitações
- Sem gesto de pinça (touch) para zoom ainda.
- Precisão do alinhamento por clique depende do zoom (~1 px de imagem por px de tela).

## Atualização 2026-12-02 — dois tipos de mapa
- Migração `00014`: `maps.kind` = `battle` (mapa de mesa: grid, tokens, névoa, câmera) ou `scene`
  (imagem do lugar: fundo de roleplay). Na `/mesa`, `scene` aparece inteira (contain), sem grid/tokens/
  névoa; o controle do mapa só existe para `battle`. Destacar a sala na imagem fica com o mestre.
- Uma entrada do Mundo pode apontar para uma imagem do lugar e mostrá-la na mesa.

## Atualização 2026-12-03 — arraste respeita o deslocamento
- **Escala:** a que o mapa já tinha — `feet_per_cell` e `diagonal` (5e ou 5-10-5). Nada novo no banco.
- **Deslocamento no token:** `speed` (pés) na resposta do **mestre** (`withSpeeds`, em `tokens.go`); a mesa
  não recebe (a velocidade do monstro é do mestre). Herói: `Computed.Speed` (motor, calculado na hora — a
  ficha muda, o limite acompanha). Monstro: `data.speed.walk` do compêndio, via LEFT JOIN em `ListTokens`;
  sem andar (fantasma) usa o maior dos outros (voo, natação). Marcador ou sem dado: move livre.
- **Limite = `floor(speed / feet_per_cell)` quadrados**, contados pela regra de diagonal do mapa.
- **Ímã:** solto além do limite, o token fica no último quadrado alcançável da reta origem → ponteiro
  (`clampCell` em `geometry.ts`). Durante o arraste o token já para na borda; a mesa recebe o quadrado
  preso (o "fantasma" do WebSocket é o mesmo).
- **Alt = livre** (o mestre manda), com a área ainda visível (tracejada) e a régua vermelha com
  "⚠ além do deslocamento". Apertar/soltar Alt com o token parado refaz a conta na hora. No toque não há
  Alt: a caixa "🧲 parar no deslocamento" do painel de tokens desliga o limite.
- **Por que no front:** é ajuda ao mestre, não regra imposta — o servidor continua aceitando qualquer
  posição (o mestre pode corrigir o que quiser). Não conta movimento já gasto no turno (sem iniciativa
  ainda); cada arraste parte do lugar onde o token estava.
