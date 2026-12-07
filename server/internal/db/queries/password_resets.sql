-- "Esqueci a senha" (ADR 0034).

-- name: SavePasswordReset :execrows
-- No máximo um código por minuto por pessoa (0 linhas = cedo demais, não envia).
INSERT INTO password_resets (user_id, code_hash, expires_at)
VALUES ($1, $2, now() + interval '15 minutes')
ON CONFLICT (user_id) DO UPDATE
SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, created_at = now()
WHERE password_resets.created_at < now() - interval '1 minute';

-- name: TryPasswordReset :one
-- Conta a tentativa ANTES de conferir o código, numa operação só: pedidos
-- simultâneos não passam do limite de 5.
UPDATE password_resets SET attempts = attempts + 1
WHERE user_id = $1 AND expires_at > now() AND attempts < 5
RETURNING code_hash;

-- name: UsePasswordReset :execrows
-- Código usado uma vez só (0 linhas = outro pedido já usou).
DELETE FROM password_resets WHERE user_id = $1 AND code_hash = $2;

-- name: DeletePasswordReset :exec
DELETE FROM password_resets WHERE user_id = $1;
