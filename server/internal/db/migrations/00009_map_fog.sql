-- Névoa de guerra (ADR 0021). fog = quadrados REVELADOS, em faixas por linha:
-- [[linha, colInicial, colFinal], ...]. Ligar a névoa começa com tudo coberto.

-- +goose Up
ALTER TABLE maps
    ADD COLUMN fog_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN fog         jsonb   NOT NULL DEFAULT '[]';

-- +goose Down
ALTER TABLE maps DROP COLUMN fog_enabled, DROP COLUMN fog;
