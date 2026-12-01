-- Queries de usuários. O sqlc lê este arquivo e gera funções Go tipadas
-- em internal/db/sqlc. O comentário "-- name:" define o nome da função
-- e o formato do retorno:
--   :one      = uma linha        :many = várias linhas
--   :exec     = nada             :execrows = nº de linhas afetadas

-- name: CountUsers :one
SELECT count(*) FROM users;

-- name: CreateUser :one
INSERT INTO users (username, password_hash, is_admin, is_master)
VALUES ($1, $2, $3, $4)
RETURNING id, username, is_admin, is_master;

-- name: GetUserByUsername :one
-- lower() dos dois lados usa o índice users_username_lower_idx.
SELECT id, username, password_hash, is_admin, is_master
FROM users
WHERE lower(username) = lower($1);

-- name: GetUserPasswordHash :one
SELECT password_hash FROM users WHERE id = $1;

-- name: ListUsers :many
SELECT id, username, is_admin, is_master, created_at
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
