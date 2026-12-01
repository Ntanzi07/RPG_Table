-- Compêndio: magias, monstros, itens, classes... (ADR 0011)
-- Uma tabela genérica; o conteúdo de cada tipo fica em JSONB.

-- +goose Up

-- pg_trgm: busca por "pedaço" de texto (ILIKE '%fire%') usando índice.
-- unaccent: "missil" encontra "Míssil".
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() não é IMMUTABLE (depende de um dicionário que poderia mudar),
-- e o Postgres só aceita funções IMMUTABLE em índices. Este embrulho promete
-- que é imutável — verdade na prática, porque não trocamos o dicionário.
-- +goose StatementBegin
CREATE FUNCTION search_norm(text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
    AS $$ SELECT lower(public.unaccent('public.unaccent'::regdictionary, $1)) $$;
-- +goose StatementEnd

CREATE TABLE compendium_entries (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind       text        NOT NULL,          -- 'spells', 'monsters', 'equipment'...
    slug       text        NOT NULL,          -- 'fireball' (estável, usado nas referências)
    name       text        NOT NULL,          -- nome original (inglês no SRD)
    name_pt    text,                          -- tradução, quando houver
    source     text        NOT NULL,          -- 'srd-5.1' | 'mesa' | futuramente 'open5e:<livro>'
    meta       jsonb       NOT NULL DEFAULT '{}', -- resumo para listas (nível, ND, raridade...)
    data       jsonb       NOT NULL,          -- conteúdo completo
    data_pt    jsonb,                         -- conteúdo traduzido, quando houver
    private    boolean     NOT NULL DEFAULT false, -- conteúdo "da mesa": nunca exportado
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (kind, source, slug)
);

CREATE INDEX compendium_kind_name_idx ON compendium_entries (kind, name);
CREATE INDEX compendium_name_trgm_idx ON compendium_entries USING gin (search_norm(name) gin_trgm_ops);
CREATE INDEX compendium_name_pt_trgm_idx ON compendium_entries USING gin (search_norm(name_pt) gin_trgm_ops);

-- Controle de importação: qual versão de cada fonte está carregada.
-- Se o arquivo embutido mudar (hash diferente), a API reimporta ao subir.
CREATE TABLE compendium_sources (
    source      text PRIMARY KEY,
    version     text        NOT NULL,
    entries     integer     NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE compendium_sources;
DROP TABLE compendium_entries;
DROP FUNCTION search_norm(text);
