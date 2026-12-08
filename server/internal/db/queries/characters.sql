-- Fichas (ADR 0013).

-- name: ListCharacters :many
-- Resumo PÚBLICO: as fichas da pessoa (em qualquer campanha) e as da campanha em que ela está.
SELECT c.id, c.owner_id, u.username AS owner_name, c.name, c.photo, c.photo_crop,
       c.race, c.subrace, c.background, c.classes, c.updated_at,
       c.campaign_id, coalesce(k.name, '') AS campaign_name
FROM characters c
JOIN users u ON u.id = c.owner_id
LEFT JOIN campaigns k ON k.id = c.campaign_id
WHERE c.owner_id = sqlc.arg(user_id)::uuid OR c.campaign_id = sqlc.narg(campaign_id)::uuid
ORDER BY lower(c.name);

-- name: GetCharacter :one
SELECT c.*, u.username AS owner_name, coalesce(k.name, '') AS campaign_name
FROM characters c
JOIN users u ON u.id = c.owner_id
LEFT JOIN campaigns k ON k.id = c.campaign_id
WHERE c.id = $1;

-- name: CreateCharacter :one
INSERT INTO characters (
    owner_id, name, race, subrace, background, classes, alignment, xp,
    ability_method, abilities, ability_adjust, skills, inventory, spells, currency,
    hp_current, hp_temp, hp_max_override, ac_bonus,
    story, appearance, personality, notes, choices, campaign_id
) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8,
    $9, $10, $11, $12, $13, $14, $15,
    $16, $17, $18, $19,
    $20, $21, $22, $23, $24, $25
)
RETURNING id;

-- name: UpdateCharacter :execrows
UPDATE characters SET
    name = $2, race = $3, subrace = $4, background = $5, classes = $6,
    alignment = $7, xp = $8, ability_method = $9, abilities = $10,
    ability_adjust = $11, skills = $12, inventory = $13, spells = $14,
    currency = $15, hp_current = $16, hp_temp = $17, hp_max_override = $18,
    ac_bonus = $19, story = $20, appearance = $21, personality = $22,
    notes = $23, choices = $24, updated_at = now()
WHERE id = $1;

-- name: SetCharacterPhoto :one
-- Devolve a foto ANTIGA, para o handler apagar o arquivo do disco.
UPDATE characters c SET photo = $2, photo_crop = $3, updated_at = now()
FROM (SELECT photo AS old_photo FROM characters WHERE id = $1) old
WHERE c.id = $1
RETURNING old.old_photo;

-- name: SetCharacterPhotoCrop :exec
UPDATE characters SET photo_crop = $2, updated_at = now() WHERE id = $1;

-- name: DeleteCharacter :one
DELETE FROM characters WHERE id = $1 RETURNING photo;

-- name: ListRuleEntries :many
-- Carrega no cache do motor só os tipos que ele usa. Ordem: outros livros, depois SRD
-- (o último a entrar vence); com campaign_id, é conteúdo da mesa e vai para a camada dela.
SELECT kind, slug, data, campaign_id
FROM compendium_entries
WHERE kind = ANY(sqlc.arg(kinds)::text[])
ORDER BY source = 'srd-5.1', source, kind, slug;

-- name: LockCharacterSession :one
-- Painel de sessão: trava a linha (FOR UPDATE) para dano/cura de duas telas
-- ao mesmo tempo (jogador e mestre) não se atropelarem.
SELECT hp_current, hp_temp, session
FROM characters WHERE id = $1
FOR UPDATE;

-- name: SetCharacterSession :exec
UPDATE characters SET hp_current = $2, hp_temp = $3, session = $4, updated_at = now()
WHERE id = $1;

-- name: LockCharacterLevel :one
-- Subir de nível (painel do mestre): trava a linha e lê o que muda junto.
SELECT classes, hp_current, session
FROM characters WHERE id = $1
FOR UPDATE;

-- name: SetCharacterLevel :exec
UPDATE characters SET classes = $2, hp_current = $3, session = $4, updated_at = now()
WHERE id = $1;

-- name: PatchCharacterNotebook :exec
-- Edição direto na ficha (ADR 0031): só os campos do "caderno" do jogador. Campo nulo = não mexe.
-- Não toca em PV, nível nem sessão — que o mestre pode estar mudando ao vivo.
UPDATE characters SET
    name        = coalesce(sqlc.narg(name), name),
    alignment   = coalesce(sqlc.narg(alignment), alignment),
    inventory   = coalesce(sqlc.narg(inventory)::jsonb, inventory),
    currency    = coalesce(sqlc.narg(currency)::jsonb, currency),
    story       = coalesce(sqlc.narg(story), story),
    appearance  = coalesce(sqlc.narg(appearance), appearance),
    personality = coalesce(sqlc.narg(personality), personality),
    notes       = coalesce(sqlc.narg(notes), notes),
    updated_at  = now()
WHERE id = sqlc.arg(id);
