-- Escolhas extras da ficha (Parte 7): bônus raciais à escolha, ferramentas/
-- instrumentos e idiomas. Um JSONB só: {raceAbilities, proficiencies, languages}.

-- +goose Up
ALTER TABLE characters ADD COLUMN choices jsonb NOT NULL DEFAULT '{}';

-- +goose Down
ALTER TABLE characters DROP COLUMN choices;
