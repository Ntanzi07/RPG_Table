-- Sessões de login. token_hash = SHA-256 do token que está no cookie.

-- name: CreateSession :exec
INSERT INTO sessions (token_hash, user_id, expires_at)
VALUES ($1, $2, $3);

-- name: GetSessionUser :one
-- Uma query só resolve "o cookie é válido?" e "quem é o usuário?".
SELECT u.id, u.username, u.is_admin, u.email
FROM sessions s
JOIN users u ON u.id = s.user_id
WHERE s.token_hash = $1
  AND s.expires_at > now();

-- name: DeleteSession :exec
DELETE FROM sessions WHERE token_hash = $1;

-- name: DeleteUserSessions :exec
DELETE FROM sessions WHERE user_id = $1;

-- name: DeleteOtherSessions :execrows
-- Todas menos a deste aparelho; as vencidas não contam.
DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2 AND expires_at > now();

-- name: DeleteExpiredSessions :exec
DELETE FROM sessions WHERE expires_at <= now();
