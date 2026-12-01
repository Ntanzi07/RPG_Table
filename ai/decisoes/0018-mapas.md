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
