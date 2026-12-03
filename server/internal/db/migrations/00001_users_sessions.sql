-- +goose Up

-- Usuários: o mestre e os jogadores.
CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username      text        NOT NULL CHECK (length(username) BETWEEN 2 AND 32),
    password_hash text        NOT NULL,
    is_master     boolean     NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- "Nathan" e "nathan" são o mesmo usuário.
CREATE UNIQUE INDEX users_username_lower_idx ON users (lower(username));

-- Só pode existir UM mestre. Índice único parcial: a regra fica no banco,
-- não depende de o código lembrar de checar.
CREATE UNIQUE INDEX users_single_master_idx ON users (is_master) WHERE is_master;

-- Sessões de login. Guardamos o HASH do token, não o token:
-- se alguém ler o banco, não consegue se passar por ninguém.
CREATE TABLE sessions (
    token_hash bytea       PRIMARY KEY,
    user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);

-- +goose Down
DROP TABLE sessions;
DROP TABLE users;
