-- Tokens no mapa (ADR 0020).

-- name: ListTokens :many
-- Personagem: nome e foto vêm da ficha (LEFT JOIN — monstros não têm ficha).
-- Monstro: os deslocamentos do compêndio ({"walk": "30 ft.", "fly": ...}) para
-- o limite do arraste no controle do mestre (o Go escolhe qual usar).
SELECT t.id, t.map_id, t.kind, t.character_id, t.monster_slug, t.monster_source,
       t.label, t.size, t.col, t.row, t.hidden,
       c.photo AS character_photo, c.name AS character_name,
       coalesce(e.data->>'speed', '')::text AS monster_speed
FROM map_tokens t
LEFT JOIN characters c ON c.id = t.character_id
LEFT JOIN compendium_entries e
       ON e.kind = 'monsters' AND e.slug = t.monster_slug AND e.source = t.monster_source
WHERE t.map_id = $1
ORDER BY t.created_at;

-- name: GetToken :one
SELECT * FROM map_tokens WHERE id = $1;

-- name: CreateToken :one
INSERT INTO map_tokens (map_id, kind, character_id, monster_slug, monster_source, label, size, col, row, hidden)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
RETURNING *;

-- name: UpdateToken :one
UPDATE map_tokens SET label = $2, size = $3, col = $4, row = $5, hidden = $6, updated_at = now()
WHERE id = $1
RETURNING *;

-- name: DeleteToken :one
DELETE FROM map_tokens WHERE id = $1 RETURNING map_id;

-- name: GetMonsterForToken :one
-- Nome e tamanho do monstro, na fonte exata escolhida.
SELECT name, coalesce(data->>'size', 'Medium')::text AS size
FROM compendium_entries
WHERE kind = 'monsters' AND slug = $1 AND source = $2;

-- name: CountMonsterTokens :one
-- Para numerar: "Goblin 1", "Goblin 2"...
SELECT count(*) FROM map_tokens WHERE map_id = $1 AND monster_slug = $2;
