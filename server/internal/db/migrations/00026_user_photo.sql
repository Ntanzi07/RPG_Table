-- Foto da conta (ADR 0042).

-- +goose Up
ALTER TABLE users ADD COLUMN photo text NOT NULL DEFAULT ''; -- arquivo em UPLOAD_DIR; vazio = sem foto

-- +goose Down
ALTER TABLE users DROP COLUMN photo;
