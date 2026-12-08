-- Queries de usuários. O sqlc lê este arquivo e gera funções Go tipadas
-- em internal/db/sqlc. O comentário "-- name:" define o nome da função
-- e o formato do retorno:
--   :one      = uma linha        :many = várias linhas
--   :exec     = nada             :execrows = nº de linhas afetadas

-- name: CountUsers :one
SELECT count(*) FROM users;

-- name: CreateUser :one
INSERT INTO users (username, password_hash, is_admin, email, google_sub)
VALUES ($1, $2, $3, $4, $5)
RETURNING id;

-- name: GetUser :one
-- O que a própria pessoa vê da conta. Sem senha = entra só pelo Google (ADR 0035).
SELECT id, username, is_admin, email, (google_sub IS NOT NULL)::bool AS google, (password_hash <> '')::bool AS has_password, photo, photo_crop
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
SELECT id, username, password_hash, is_admin, email
FROM users
WHERE lower(username) = lower(sqlc.arg(login)::text) OR lower(email) = lower(sqlc.arg(login)::text)
ORDER BY lower(username) = lower(sqlc.arg(login)::text) DESC
LIMIT 1;

-- name: UpdateUsername :exec
UPDATE users SET username = $2 WHERE id = $1;

-- name: SetUserPhoto :one
-- Devolve a foto anterior, para apagar o arquivo.
UPDATE users u SET photo = $2, photo_crop = $3 FROM (SELECT o.id, o.photo FROM users o WHERE o.id = $1 FOR UPDATE) old
WHERE u.id = old.id RETURNING old.photo;

-- name: SetUserPhotoCrop :exec
UPDATE users SET photo_crop = $2 WHERE id = $1;

-- name: UpdateUserEmail :exec
UPDATE users SET email = $2 WHERE id = $1;

-- name: GetUserPasswordHash :one
SELECT password_hash FROM users WHERE id = $1;

-- name: ListUsers :many
SELECT id, username, is_admin, email, (google_sub IS NOT NULL)::bool AS google, (password_hash <> '')::bool AS has_password, photo, photo_crop
FROM users
ORDER BY is_admin DESC, lower(username);

-- name: DeleteUser :one
-- "NOT is_admin": o admin não pode ser apagado (nem por engano).
DELETE FROM users WHERE id = $1 AND NOT is_admin RETURNING photo;

-- name: UpdateUserPassword :execrows
UPDATE users SET password_hash = $2 WHERE id = $1;

-- name: GetUserIDByUsername :one
-- Só o nome exato (convidar para uma campanha não pode servir para descobrir e-mails).
SELECT id FROM users WHERE lower(username) = lower(sqlc.arg(username)::text);
