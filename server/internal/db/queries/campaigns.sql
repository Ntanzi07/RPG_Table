-- Campanhas (ADR 0028).

-- name: ListCampaigns :many
SELECT c.id, c.name, c.summary, c.created_at,
       (c.id = t.active_campaign_id)::boolean AS active,
       (SELECT count(*) FROM characters h WHERE h.campaign_id = c.id) AS heroes,
       (SELECT count(*) FROM world_entries w WHERE w.campaign_id = c.id) AS world_entries,
       (SELECT count(*) FROM maps m WHERE m.campaign_id = c.id) AS maps
FROM campaigns c CROSS JOIN table_state t
ORDER BY c.created_at;

-- name: GetCampaign :one
SELECT c.*, (c.id = t.active_campaign_id)::boolean AS active
FROM campaigns c CROSS JOIN table_state t WHERE c.id = $1;

-- name: GetActiveCampaign :one
SELECT c.* FROM campaigns c JOIN table_state t ON t.active_campaign_id = c.id;

-- name: CreateCampaign :one
INSERT INTO campaigns (name, summary) VALUES ($1, $2) RETURNING *;

-- name: UpdateCampaign :execrows
UPDATE campaigns SET name = $2, summary = $3, updated_at = now() WHERE id = $1;

-- name: DeleteCampaign :execrows
-- Só apaga campanha vazia de mundo e mapas (FK RESTRICT) e que não seja a ativa.
DELETE FROM campaigns c
WHERE c.id = $1 AND c.id <> (SELECT active_campaign_id FROM table_state WHERE id = 1);

-- name: SetActiveCampaign :exec
-- Trocar de campanha tira da mesa um mapa que não seja da nova campanha.
UPDATE table_state t SET active_campaign_id = sqlc.arg(id)::uuid,
    active_map_id = CASE WHEN EXISTS (SELECT 1 FROM maps m WHERE m.id = t.active_map_id AND m.campaign_id = sqlc.arg(id)::uuid)
                         THEN t.active_map_id END
WHERE t.id = 1;

-- name: SetCharacterCampaign :execrows
UPDATE characters SET campaign_id = $2, updated_at = now() WHERE id = $1;

-- name: ListCampaignHeroIDs :many
-- Heróis da campanha ativa, para a tela de jogo (o handler carrega cada ficha inteira).
SELECT id FROM characters WHERE campaign_id = active_campaign() ORDER BY lower(name);
