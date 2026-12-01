-- Tokens no mapa (ADR 0020). Posição em QUADRADOS (col, row), não em pixels:
-- recalibrar o grid não tira ninguém do lugar, e distância vira conta de inteiros.

-- +goose Up
CREATE TABLE map_tokens (
    id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    map_id         uuid        NOT NULL REFERENCES maps (id) ON DELETE CASCADE,
    kind           text        NOT NULL CHECK (kind IN ('character', 'monster', 'marker')),
    -- personagem: aponta para a ficha (nome e foto vêm de lá, sempre atuais)
    character_id   uuid        REFERENCES characters (id) ON DELETE CASCADE,
    -- monstro: referência ao compêndio (para abrir a ficha do bicho)
    monster_slug   text,
    monster_source text,
    label          text        NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
    size           smallint    NOT NULL DEFAULT 1 CHECK (size BETWEEN 1 AND 6), -- em quadrados
    col            integer     NOT NULL,
    row            integer     NOT NULL,
    hidden         boolean     NOT NULL DEFAULT false, -- só o mestre vê (emboscadas)
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CHECK (kind <> 'character' OR character_id IS NOT NULL),
    CHECK (kind <> 'monster' OR monster_slug IS NOT NULL)
);
CREATE INDEX map_tokens_map_idx ON map_tokens (map_id);

-- +goose Down
DROP TABLE map_tokens;
