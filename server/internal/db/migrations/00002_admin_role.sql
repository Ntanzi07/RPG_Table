-- Papel de admin, separado do mestre (ADR 0010).
-- Admin = gerencia contas e escolhe o mestre. Mestre = conteúdo do jogo.
-- Nova migração em vez de editar a 00001, que já foi aplicada em bancos existentes.

-- +goose Up
ALTER TABLE users ADD COLUMN is_admin boolean NOT NULL DEFAULT false;

-- Um só admin.
CREATE UNIQUE INDEX users_single_admin_idx ON users (is_admin) WHERE is_admin;

-- Bancos que já tinham um mestre: ele vira o admin.
UPDATE users SET is_admin = true WHERE is_master;

-- +goose Down
DROP INDEX users_single_admin_idx;
ALTER TABLE users DROP COLUMN is_admin;
