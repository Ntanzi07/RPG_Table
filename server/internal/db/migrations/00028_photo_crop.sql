-- Recorte do retrato do herói e da foto da conta (ADR 0046): o arquivo fica inteiro e cada
-- formato guarda o seu, em % da imagem: {"tall": {"x": 50, "y": 30, "zoom": 140}, "square": {...}}.

-- +goose Up
ALTER TABLE characters ADD COLUMN photo_crop jsonb NOT NULL DEFAULT '{}';
ALTER TABLE users      ADD COLUMN photo_crop jsonb NOT NULL DEFAULT '{}';

-- +goose Down
ALTER TABLE users      DROP COLUMN photo_crop;
ALTER TABLE characters DROP COLUMN photo_crop;
