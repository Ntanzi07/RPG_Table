-- Mundo da campanha (ADR 0023): wiki de lugares, facções, NPCs, eventos e lore.
-- Toda entrada nasce SECRETA (revealed = false); o mestre revela quando os
-- jogadores descobrem. master_notes, map_id e a ficha de combate nunca vão
-- para os jogadores.

-- +goose Up
CREATE TABLE world_entries (
    id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    slug           text        NOT NULL UNIQUE,
    kind           text        NOT NULL CHECK (kind IN ('place', 'faction', 'npc', 'event', 'lore')),
    title          text        NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
    summary        text        NOT NULL DEFAULT '',
    body           text        NOT NULL DEFAULT '',     -- Markdown com [[links]]
    master_notes   text        NOT NULL DEFAULT '',     -- só o mestre
    image          text,
    parent_id      uuid        REFERENCES world_entries (id) ON DELETE SET NULL, -- "dentro de"
    map_id         uuid        REFERENCES maps (id) ON DELETE SET NULL,          -- só o mestre
    monster_slug   text,                                                         -- ficha de combate (só o mestre)
    monster_source text,
    revealed       boolean     NOT NULL DEFAULT false,
    links          text[]      NOT NULL DEFAULT '{}',  -- slugs citados com [[...]] (para "mencionado em")
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CHECK (parent_id IS NULL OR parent_id <> id)
);
-- GIN em array: "quem cita X?" vira busca indexada (links && ARRAY['x']).
CREATE INDEX world_links_idx  ON world_entries USING gin (links);
CREATE INDEX world_search_idx ON world_entries USING gin (search_norm(title) gin_trgm_ops);
CREATE INDEX world_parent_idx ON world_entries (parent_id);

-- +goose Down
DROP TABLE world_entries;
