-- Mundo (ADR 0023). onlyRevealed = true para quem não é mestre.

-- name: ListWorld :many
SELECT id, slug, kind, title, summary, image, parent_id, revealed
FROM world_entries
WHERE (NOT sqlc.arg(only_revealed)::boolean OR revealed)
  AND (sqlc.narg(kind)::text IS NULL OR kind = sqlc.narg(kind))
  AND (sqlc.narg(q)::text IS NULL OR search_norm(title) LIKE '%' || search_norm(sqlc.narg(q)) || '%'
       OR search_norm(summary) LIKE '%' || search_norm(sqlc.narg(q)) || '%')
ORDER BY kind, search_norm(title);

-- name: GetWorldEntry :one
SELECT * FROM world_entries WHERE slug = $1;

-- name: GetWorldEntryByID :one
SELECT * FROM world_entries WHERE id = $1;

-- name: WorldSlugExists :one
SELECT EXISTS (SELECT 1 FROM world_entries WHERE slug = $1);

-- name: WorldAncestors :many
-- O caminho até a raiz (Nysara Hell › Cidadela › Taverna). WITH RECURSIVE:
-- começa no pai e vai subindo; depth limita a 20 por segurança.
WITH RECURSIVE up AS (
    SELECT e.id, e.slug, e.title, e.kind, e.revealed, e.parent_id, 1 AS depth
    FROM world_entries e WHERE e.id = (SELECT w.parent_id FROM world_entries w WHERE w.id = $1)
  UNION ALL
    SELECT p.id, p.slug, p.title, p.kind, p.revealed, p.parent_id, up.depth + 1
    FROM world_entries p JOIN up ON p.id = up.parent_id
    WHERE up.depth < 20
)
SELECT id, slug, title, kind, revealed FROM up ORDER BY depth DESC;

-- name: WorldIsDescendant :one
-- $2 está "dentro" de $1 (em qualquer nível)? Usado para impedir ciclos:
-- não dá para colocar a Cidadela dentro da própria Taverna.
WITH RECURSIVE down AS (
    SELECT id FROM world_entries WHERE parent_id = sqlc.arg(root)::uuid
  UNION
    SELECT c.id FROM world_entries c JOIN down ON c.parent_id = down.id
)
SELECT EXISTS (SELECT 1 FROM down WHERE id = sqlc.arg(candidate)::uuid);

-- name: WorldChildren :many
SELECT id, slug, kind, title, summary, image, parent_id, revealed
FROM world_entries
WHERE parent_id = $1 AND (NOT sqlc.arg(only_revealed)::boolean OR revealed)
ORDER BY search_norm(title);

-- name: WorldBacklinks :many
-- Entradas que citam esta com [[...]] (pelo slug ou pelo título atual).
SELECT id, slug, kind, title, revealed
FROM world_entries
WHERE links && sqlc.arg(keys)::text[] AND id <> sqlc.arg(self)::uuid
  AND (NOT sqlc.arg(only_revealed)::boolean OR revealed)
ORDER BY search_norm(title);

-- name: CreateWorldEntry :one
INSERT INTO world_entries (slug, kind, title, summary, body, master_notes, parent_id, map_id,
                           monster_slug, monster_source, revealed, links)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
RETURNING *;

-- name: UpdateWorldEntry :one
UPDATE world_entries SET kind = $2, title = $3, summary = $4, body = $5, master_notes = $6,
    parent_id = $7, map_id = $8, monster_slug = $9, monster_source = $10, revealed = $11,
    links = $12, updated_at = now()
WHERE id = $1
RETURNING *;

-- name: SetWorldRevealed :execrows
UPDATE world_entries SET revealed = $2, updated_at = now() WHERE slug = $1;

-- name: SetWorldImage :one
-- Devolve a imagem ANTIGA (para apagar o arquivo).
UPDATE world_entries n SET image = $2, updated_at = now()
FROM world_entries o WHERE n.id = o.id AND n.id = $1
RETURNING o.image AS old_image;

-- name: DeleteWorldEntry :one
DELETE FROM world_entries WHERE slug = $1 RETURNING image;
