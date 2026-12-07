-- Queries de usuários. O sqlc lê este arquivo e gera funções Go tipadas
-- em internal/db/sqlc. O comentário "-- name:" define o nome da função
-- e o formato do retorno:
--   :one      = uma linha        :many = várias linhas
--   :exec     = nada             :execrows = nº de linhas afetadas

-- name: CountUsers :one
SELECT count(*) FROM users;

-- name: CreateUser :one
INSERT INTO users (username, password_hash, is_admin, is_master, email, google_sub)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id;

-- name: GetUser :one
-- O que a própria pessoa vê da conta. Sem senha = entra só pelo Google (ADR 0035).
SELECT id, username, is_admin, is_master, email, (google_sub IS NOT NULL)::bool AS google, (password_hash <> '')::bool AS has_password
FROM users WHERE id = $1;

-- name: GetUserIDByGoogle :one
SELECT id FROM users WHERE google_sub = $1;

-- name: LinkGoogle :execrows
UPDATE users SET google_sub = $2 WHERE id = $1 AND (google_sub IS NULL OR google_sub = $2);

-- name: UnlinkGoogle :execrows
UPDATE users SET google_sub = NULL WHERE id = $1 AND password_hash <> '';

-- name: GetUserByLogin :one
-- Nome de usuário ou e-mail (ADR 0034). lower() dos dois lados usa os índices.
-- Se um nome antigo for igual ao e-mail de outra conta, vale o nome.
SELECT id, username, password_hash, is_admin, is_master, email
FROM users
WHERE lower(username) = lower(sqlc.arg(login)::text) OR lower(email) = lower(sqlc.arg(login)::text)
ORDER BY lower(username) = lower(sqlc.arg(login)::text) DESC
LIMIT 1;

-- name: UpdateUserEmail :exec
UPDATE users SET email = $2 WHERE id = $1;

-- name: GetUserPasswordHash :one
SELECT password_hash FROM users WHERE id = $1;

-- name: ListUsers :many
SELECT id, username, is_admin, is_master, email, (google_sub IS NOT NULL)::bool AS google, (password_hash <> '')::bool AS has_password
FROM users
ORDER BY is_admin DESC, is_master DESC, lower(username);

-- name: DeleteUser :execrows
-- "NOT is_admin": o admin não pode ser apagado (nem por engano).
DELETE FROM users WHERE id = $1 AND NOT is_admin;

-- name: UpdateUserPassword :execrows
UPDATE users SET password_hash = $2 WHERE id = $1;

-- Troca de mestre: as duas queries abaixo rodam na MESMA transação
-- (ver httpapi/users.go). Primeiro tira de quem tem, depois dá ao novo —
-- nessa ordem para não esbarrar no índice de mestre único.

-- name: ClearMaster :exec
UPDATE users SET is_master = false WHERE is_master;

-- name: SetMaster :execrows
UPDATE users SET is_master = true WHERE id = $1;
