-- Combate no mapa (ADR 0044): PV dos monstros e ordem de iniciativa.

-- +goose Up
ALTER TABLE map_tokens
    ADD COLUMN hp_current integer CHECK (hp_current >= 0), -- NULL = cheio
    ADD COLUMN hp_max     integer CHECK (hp_max > 0),      -- NULL = o do compêndio
    ADD COLUMN initiative integer;                         -- NULL = fora da ordem
ALTER TABLE maps
    ADD COLUMN combat_round  integer NOT NULL DEFAULT 0,   -- 0 = sem combate
    ADD COLUMN turn_token_id uuid REFERENCES map_tokens (id) ON DELETE SET NULL;

-- +goose Down
ALTER TABLE maps DROP COLUMN turn_token_id, DROP COLUMN combat_round;
ALTER TABLE map_tokens DROP COLUMN initiative, DROP COLUMN hp_max, DROP COLUMN hp_current;
