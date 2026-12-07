-- Enquadramento da imagem do Mundo (ADR 0036): o ponto (em % da imagem) que fica
-- no centro quando ela é cortada (banner, cartões) e o zoom (100 = sem zoom).

-- +goose Up
ALTER TABLE world_entries
    ADD COLUMN image_x    integer NOT NULL DEFAULT 50 CHECK (image_x BETWEEN 0 AND 100),
    ADD COLUMN image_y    integer NOT NULL DEFAULT 50 CHECK (image_y BETWEEN 0 AND 100),
    ADD COLUMN image_zoom integer NOT NULL DEFAULT 100 CHECK (image_zoom BETWEEN 100 AND 300);

-- Retratos costumam ter o rosto no alto, e o texto do cartão cobre a parte de baixo: já melhora os personagens que existem.
UPDATE world_entries SET image_y = 35 WHERE kind = 'npc';

-- +goose Down
ALTER TABLE world_entries DROP COLUMN image_zoom, DROP COLUMN image_y, DROP COLUMN image_x;
