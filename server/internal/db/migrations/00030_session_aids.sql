-- Auxílios da sessão (ADR 0048). frozen_table: o que os jogadores continuam vendo enquanto o mestre
-- monta o mapa que está na mesa (NULL = ao vivo). session_notes: bloco de notas do mestre.

-- +goose Up
ALTER TABLE campaigns
    ADD COLUMN frozen_table  jsonb,
    ADD COLUMN session_notes text NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE campaigns DROP COLUMN session_notes, DROP COLUMN frozen_table;
