-- Cenário na mesa (ADR 0030): o mestre escolhe um lugar do Mundo e a tela da mesa
-- mostra só a imagem dele (o banner), sem grid nem tokens. Mesa mostra UM por vez:
-- mapa (active_map_id) OU cenário (active_scene_id) — escolher um limpa o outro.

-- +goose Up
ALTER TABLE table_state ADD COLUMN active_scene_id uuid REFERENCES world_entries (id) ON DELETE SET NULL;

-- +goose Down
ALTER TABLE table_state DROP COLUMN active_scene_id;
