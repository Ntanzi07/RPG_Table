-- Fichas de personagem (ADR 0013).
-- Só ESCOLHAS ficam aqui; o derivado (CA, PV, ataques...) é calculado pelo
-- motor de regras. Campos simples viram colunas; listas viram JSONB.

-- +goose Up
CREATE TABLE characters (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id        uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name            text        NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
    photo           text,                       -- nome do arquivo em UPLOAD_DIR

    -- escolhas que apontam para o compêndio (kind/slug)
    race            text        NOT NULL DEFAULT '',
    subrace         text        NOT NULL DEFAULT '',
    background      text        NOT NULL DEFAULT '',
    classes         jsonb       NOT NULL DEFAULT '[]', -- [{class, subclass, level}] — pronto p/ multiclasse

    alignment       text        NOT NULL DEFAULT '',
    xp              integer     NOT NULL DEFAULT 0,

    ability_method  text        NOT NULL DEFAULT 'rolled'
                    CHECK (ability_method IN ('rolled', 'point-buy', 'standard-array')),
    abilities       jsonb       NOT NULL DEFAULT '{}', -- base: {"str":15,...}
    ability_adjust  jsonb       NOT NULL DEFAULT '{}', -- aumentos/talentos/regras da casa
    skills          text[]      NOT NULL DEFAULT '{}', -- perícias escolhidas
    inventory       jsonb       NOT NULL DEFAULT '[]', -- [{kind, slug, qty, equipped, notes}]
    spells          jsonb       NOT NULL DEFAULT '[]', -- [{slug, prepared}]
    currency        jsonb       NOT NULL DEFAULT '{}', -- {"gp": 10, ...}

    -- estado que muda durante o jogo
    hp_current      integer,
    hp_temp         integer     NOT NULL DEFAULT 0,
    hp_max_override integer,
    ac_bonus        integer     NOT NULL DEFAULT 0,

    -- texto: público (story, appearance) e privado (personality, notes)
    story           text        NOT NULL DEFAULT '',
    appearance      text        NOT NULL DEFAULT '',
    personality     text        NOT NULL DEFAULT '',
    notes           text        NOT NULL DEFAULT '',

    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX characters_owner_idx ON characters (owner_id);

-- +goose Down
DROP TABLE characters;
