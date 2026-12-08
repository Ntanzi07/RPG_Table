-- Campanhas (ADR 0028 e 0039).

-- name: ListMyCampaigns :many
-- Só as campanhas em que a pessoa está (mestrando ou jogando).
SELECT c.id, c.name, c.summary, c.created_at,
       (c.master_id IS NOT DISTINCT FROM sqlc.arg(user_id)::uuid)::bool AS master,
       coalesce(u.username, '')::text AS master_name,
       (SELECT count(*) FROM campaign_members p WHERE p.campaign_id = c.id) AS players,
       (SELECT count(*) FROM characters h WHERE h.campaign_id = c.id) AS heroes,
       (SELECT count(*) FROM world_entries w WHERE w.campaign_id = c.id) AS world_entries,
       (SELECT count(*) FROM maps m WHERE m.campaign_id = c.id) AS maps
FROM campaigns c LEFT JOIN users u ON u.id = c.master_id
WHERE c.master_id = sqlc.arg(user_id)::uuid
   OR EXISTS (SELECT 1 FROM campaign_members p WHERE p.campaign_id = c.id AND p.user_id = sqlc.arg(user_id)::uuid)
ORDER BY c.created_at;

-- name: GetCampaignRole :one
-- A campanha, se a pessoa estiver nela, e se ela é a mestre. Sem linha = não está (ou não existe).
SELECT c.id, c.name, c.packages, (c.master_id IS NOT DISTINCT FROM sqlc.arg(user_id)::uuid)::bool AS master
FROM campaigns c
WHERE c.id = sqlc.arg(id)::uuid
  AND (c.master_id = sqlc.arg(user_id)::uuid
       OR EXISTS (SELECT 1 FROM campaign_members p WHERE p.campaign_id = c.id AND p.user_id = sqlc.arg(user_id)::uuid));

-- name: CreateCampaign :one
INSERT INTO campaigns (name, summary, master_id) VALUES ($1, $2, $3) RETURNING *;

-- name: UpdateCampaign :execrows
UPDATE campaigns SET name = $2, summary = $3, updated_at = now() WHERE id = $1;

-- name: SetCampaignPackages :exec
-- Guarda só o que existe; o SRD vale sempre e não entra na lista.
UPDATE campaigns SET updated_at = now(), packages = (
    SELECT coalesce(array_agg(s.source ORDER BY s.source), '{}') FROM compendium_sources s
    WHERE s.source <> 'srd-5.1' AND s.source = ANY(sqlc.arg(packages)::text[]))
WHERE id = $1;

-- name: DeleteCampaign :execrows
-- Só apaga campanha vazia de mundo, mapas e conteúdo da mesa (FK RESTRICT).
DELETE FROM campaigns WHERE id = $1;

-- name: AdoptCampaigns :exec
-- Primeira conta do site: fica com as campanhas que nasceram com o banco.
UPDATE campaigns SET master_id = $1 WHERE master_id IS NULL;

-- name: ListAllCampaigns :many
-- Admin: quem mestra o quê (para passar a campanha adiante).
SELECT c.id, c.name, c.master_id, coalesce(u.username, '')::text AS master_name
FROM campaigns c LEFT JOIN users u ON u.id = c.master_id ORDER BY c.created_at;

-- name: LockCampaignMaster :one
SELECT master_id FROM campaigns WHERE id = $1 FOR UPDATE;

-- name: SetCampaignMaster :exec
UPDATE campaigns SET master_id = $2, updated_at = now() WHERE id = $1;

-- name: ListCampaignMembers :many
-- O mestre primeiro, depois os jogadores; com os heróis de cada um nesta campanha.
SELECT u.id, u.username, u.photo, u.photo_crop, (u.id = c.master_id)::bool AS master,
       (SELECT coalesce(array_agg(h.name ORDER BY lower(h.name)), '{}') FROM characters h
        WHERE h.owner_id = u.id AND h.campaign_id = c.id)::text[] AS heroes
FROM campaigns c
JOIN users u ON u.id = c.master_id
     OR EXISTS (SELECT 1 FROM campaign_members p WHERE p.campaign_id = c.id AND p.user_id = u.id)
WHERE c.id = $1
ORDER BY (u.id = c.master_id) DESC, lower(u.username);

-- name: AddCampaignMember :exec
INSERT INTO campaign_members (campaign_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;

-- name: RemoveCampaignMember :execrows
DELETE FROM campaign_members WHERE campaign_id = $1 AND user_id = $2;

-- name: ReleaseHeroes :exec
-- Quem sai da campanha leva as fichas (ficam "fora de campanha").
UPDATE characters SET campaign_id = NULL, updated_at = now() WHERE campaign_id = $1 AND owner_id = $2;

-- name: SetCharacterCampaign :execrows
UPDATE characters SET campaign_id = $2, updated_at = now() WHERE id = $1;

-- name: DeleteStrayTokens :exec
-- Tokens de heróis desta pessoa em mapas de campanhas onde o herói não joga mais.
DELETE FROM map_tokens t USING characters h, maps m
WHERE t.character_id = h.id AND t.map_id = m.id
  AND h.owner_id = $1 AND h.campaign_id IS DISTINCT FROM m.campaign_id;

-- name: ListCampaignHeroIDs :many
-- Heróis da campanha, para a tela de jogo (o handler carrega cada ficha inteira).
SELECT id FROM characters WHERE campaign_id = $1 ORDER BY lower(name);
