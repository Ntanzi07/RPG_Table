-- Formato da imagem do Mundo (ADR 0047): "wide" = banner no alto da página, "tall" = retrato ao
-- lado do texto. image_crop guarda um recorte por lugar, como photo_crop: {"wide", "tall", "card"}.

-- +goose Up
ALTER TABLE world_entries
    ADD COLUMN image_layout text  NOT NULL DEFAULT 'wide' CHECK (image_layout IN ('wide', 'tall')),
    ADD COLUMN image_crop   jsonb NOT NULL DEFAULT '{}';

-- Nada muda de cara: personagem continua com o retrato inteiro (sem recorte "tall"), o resto com o banner.
UPDATE world_entries SET
    image_layout = CASE WHEN kind = 'npc' THEN 'tall' ELSE 'wide' END,
    image_crop = jsonb_build_object('card', f.focus) || CASE WHEN kind = 'npc' THEN '{}' ELSE jsonb_build_object('wide', f.focus) END
FROM (SELECT id, jsonb_build_object('x', image_x, 'y', image_y, 'zoom', image_zoom) AS focus FROM world_entries) f
WHERE f.id = world_entries.id AND image <> '';

ALTER TABLE world_entries DROP COLUMN image_zoom, DROP COLUMN image_y, DROP COLUMN image_x;

-- +goose Down
ALTER TABLE world_entries
    ADD COLUMN image_x    integer NOT NULL DEFAULT 50 CHECK (image_x BETWEEN 0 AND 100),
    ADD COLUMN image_y    integer NOT NULL DEFAULT 50 CHECK (image_y BETWEEN 0 AND 100),
    ADD COLUMN image_zoom integer NOT NULL DEFAULT 100 CHECK (image_zoom BETWEEN 100 AND 300);
UPDATE world_entries SET
    image_x = round((image_crop #>> '{card,x}')::numeric),
    image_y = round((image_crop #>> '{card,y}')::numeric),
    image_zoom = least(300, round((image_crop #>> '{card,zoom}')::numeric))
WHERE image_crop ? 'card';
ALTER TABLE world_entries DROP COLUMN image_crop, DROP COLUMN image_layout;
