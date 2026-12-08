-- Mapas (ADR 0018).

-- name: ListMaps :many
-- "IS NOT DISTINCT FROM" em vez de "=": sem mapa ativo, active_map_id é NULL,
-- e em SQL NULL = x dá NULL (não false) — o Go não aceita NULL num bool.
SELECT m.id, m.name, m.image, m.width, m.height, m.updated_at, m.kind,
       (c.active_map_id IS NOT DISTINCT FROM m.id)::boolean AS active
FROM maps m JOIN campaigns c ON c.id = m.campaign_id
WHERE m.campaign_id = $1
ORDER BY m.created_at DESC;

-- name: GetMap :one
SELECT * FROM maps WHERE id = $1;

-- name: CreateMap :one
INSERT INTO maps (name, image, width, height, kind, campaign_id) VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: UpdateMapSettings :one
UPDATE maps SET name = $2, grid_size = $3, grid_offset_x = $4, grid_offset_y = $5,
    show_grid = $6, feet_per_cell = $7, diagonal = $8, updated_at = now()
WHERE id = $1
RETURNING *;

-- name: UpdateMapView :execrows
UPDATE maps SET view = $2, updated_at = now() WHERE id = $1;

-- name: DeleteMap :one
DELETE FROM maps WHERE id = $1 RETURNING image;

-- name: GetActiveMap :one
SELECT m.* FROM maps m JOIN campaigns c ON c.active_map_id = m.id WHERE c.id = $1;

-- name: SetActiveMap :execrows
-- Mapa e cenário dividem a mesa: pôr um mapa (ou limpar, com NULL) tira o cenário.
-- Trocar o que a mesa mostra também descongela (ADR 0048).
-- O mapa tem de ser da própria campanha (0 linhas = não é).
UPDATE campaigns c SET active_map_id = sqlc.narg(map_id)::uuid, active_scene_id = NULL, frozen_table = NULL
WHERE c.id = sqlc.arg(id) AND (sqlc.narg(map_id)::uuid IS NULL
      OR EXISTS (SELECT 1 FROM maps m WHERE m.id = sqlc.narg(map_id)::uuid AND m.campaign_id = c.id));

-- name: SetActiveScene :execrows
UPDATE campaigns c SET active_scene_id = sqlc.arg(scene_id)::uuid, active_map_id = NULL, frozen_table = NULL
WHERE c.id = sqlc.arg(id)
  AND EXISTS (SELECT 1 FROM world_entries w WHERE w.id = sqlc.arg(scene_id)::uuid AND w.campaign_id = c.id);

-- name: GetFrozenTable :one
SELECT coalesce(frozen_table, 'null')::jsonb AS frozen_table FROM campaigns WHERE id = $1;

-- name: SetFrozenTable :exec
UPDATE campaigns SET frozen_table = $2 WHERE id = $1;

-- name: GetSessionNotes :one
SELECT session_notes FROM campaigns WHERE id = $1;

-- name: SetSessionNotes :exec
UPDATE campaigns SET session_notes = $2 WHERE id = $1;

-- name: ListStagePlaces :many
-- Entradas do Mundo do que está no palco do mestre, com as notas secretas.
SELECT slug, title, summary, master_notes FROM world_entries
WHERE campaign_id = sqlc.arg(campaign_id)
  AND (map_id = sqlc.narg(map_id)::uuid OR id = sqlc.narg(scene_id)::uuid)
ORDER BY lower(title);

-- name: GetActiveScene :one
SELECT w.id, w.slug, w.title, coalesce(w.image, '')::text AS image
FROM world_entries w JOIN campaigns c ON c.active_scene_id = w.id WHERE c.id = $1;

-- name: ListScenes :many
-- Cenários = lugares da campanha com imagem (o banner da entrada).
SELECT w.id, w.slug, w.title, w.image::text AS image, w.revealed,
       w.image_crop,
       (c.active_scene_id IS NOT DISTINCT FROM w.id)::boolean AS active
FROM world_entries w JOIN campaigns c ON c.id = w.campaign_id
WHERE w.campaign_id = $1 AND w.kind = 'place'
  AND w.image IS NOT NULL AND w.image <> ''
ORDER BY lower(w.title);

-- name: GetMapForUpdate :one
-- FOR UPDATE trava a linha até o fim da transação: dois cliques rápidos do
-- mestre na névoa não se atropelam (um lê depois que o outro gravou).
SELECT * FROM maps WHERE id = $1 FOR UPDATE;

-- name: UpdateMapFog :exec
UPDATE maps SET fog_enabled = $2, fog = $3, updated_at = now() WHERE id = $1;

-- name: SetMapTurn :exec
-- Combate (ADR 0044): rodada 0 = sem combate.
UPDATE maps SET combat_round = $2, turn_token_id = $3, updated_at = now() WHERE id = $1;
