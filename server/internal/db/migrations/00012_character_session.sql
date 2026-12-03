-- Estado de SESSÃO da ficha (D4c): o que muda a cada rodada na mesa e não é
-- "escolha" do personagem. PV atual/temporário continuam nas colunas próprias
-- (hp_current, hp_temp); o resto fica num JSONB para crescer sem migração:
--   {"deathSaves":{"successes":0,"failures":0}, "conditions":["poisoned"],
--    "exhaustion":0, "inspiration":false, "slotsUsed":{"1":2}, "hitDiceUsed":1}
-- Regras de dano/cura/descanso: server/internal/rules/session.go.

-- +goose Up
ALTER TABLE characters ADD COLUMN session jsonb NOT NULL DEFAULT '{}';

-- +goose Down
ALTER TABLE characters DROP COLUMN session;
