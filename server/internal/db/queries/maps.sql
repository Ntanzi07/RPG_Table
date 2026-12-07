-- Mapas (ADR 0018).

-- name: ListMaps :many
-- "IS NOT DISTINCT FROM" em vez de "=": sem mapa ativo, active_map_id é NULL,
-- e em SQL NULL = x dá NULL (não false) — o Go não aceita NULL num bool.
SELECT m.id, m.name, m.image, m.width, m.height, m.updated_at, m.kind,
       (t.active_map_id IS NOT DISTINCT FROM m.id)::boolean AS active
FROM maps m CROSS JOIN table_state t
WHERE m.campaign_id = t.active_campaign_id -- só os mapas da campanha ativa (ADR 0028)
ORDER BY m.created_at DESC;

-- name: GetMap :one
SELECT * FROM maps WHERE id = $1;

-- name: CreateMap :one
INSERT INTO maps (name, image, width, height, kind) VALUES ($1, $2, $3, $4, $5)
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
SELECT m.* FROM maps m JOIN table_state t ON t.active_map_id = m.id;

-- name: SetActiveMap :exec
-- Mapa e cenário dividem a mesa: pôr um mapa (ou limpar, com NULL) tira o cenário.
UPDATE table_state SET active_map_id = $1, active_scene_id = NULL WHERE id = 1;

-- name: SetActiveScene :exec
UPDATE table_state SET active_scene_id = $1, active_map_id = NULL WHERE id = 1;

-- name: GetActiveScene :one
SELECT w.id, w.slug, w.title, coalesce(w.image, '')::text AS image
FROM world_entries w JOIN table_state t ON t.active_scene_id = w.id;

-- name: ListScenes :many
-- Cenários = lugares da campanha ativa com imagem (o banner da entrada).
SELECT w.id, w.slug, w.title, w.image::text AS image, w.revealed,
       w.image_x, w.image_y, w.image_zoom,
       (t.active_scene_id IS NOT DISTINCT FROM w.id)::boolean AS active
FROM world_entries w CROSS JOIN table_state t
WHERE w.campaign_id = t.active_campaign_id AND w.kind = 'place'
  AND w.image IS NOT NULL AND w.image <> ''
ORDER BY lower(w.title);

-- name: GetMapForUpdate :one
-- FOR UPDATE trava a linha até o fim da transação: dois cliques rápidos do
-- mestre na névoa não se atropelam (um lê depois que o outro gravou).
SELECT * FROM maps WHERE id = $1 FOR UPDATE;

-- name: UpdateMapFog :exec
UPDATE maps SET fog_enabled = $2, fog = $3, updated_at = now() WHERE id = $1;
