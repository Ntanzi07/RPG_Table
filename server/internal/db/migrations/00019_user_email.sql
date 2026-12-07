-- +goose Up

-- E-mail da conta (ADR 0034): opcional; serve para entrar e para recuperar a senha.
ALTER TABLE users ADD COLUMN email text;
CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));

-- Código de "esqueci a senha": um por pessoa, curto, com limite de tentativas.
CREATE TABLE password_resets (
    user_id    uuid        PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    code_hash  text        NOT NULL, -- bcrypt, como a senha
    attempts   int         NOT NULL DEFAULT 0,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE password_resets;
DROP INDEX users_email_lower_idx;
ALTER TABLE users DROP COLUMN email;
