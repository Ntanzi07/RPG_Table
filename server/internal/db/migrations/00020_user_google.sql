-- +goose Up

-- Login com Google (ADR 0035). google_sub = id fixo da conta Google.
-- Conta criada pelo Google começa sem senha: password_hash = '' (nenhuma senha confere).
ALTER TABLE users ADD COLUMN google_sub text UNIQUE;

-- +goose Down
ALTER TABLE users DROP COLUMN google_sub;
