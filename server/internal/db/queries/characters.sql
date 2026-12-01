-- Fichas (ADR 0013).

-- name: ListCharacters :many
-- Lista com o resumo PÚBLICO (todos podem ver).
SELECT c.id, c.owner_id, u.username AS owner_name, c.name, c.photo,
       c.race, c.subrace, c.background, c.classes, c.updated_at
FROM characters c
JOIN users u ON u.id = c.owner_id
ORDER BY lower(c.name);

-- name: GetCharacter :one
SELECT c.*, u.username AS owner_name
FROM characters c
JOIN users u ON u.id = c.owner_id
WHERE c.id = $1;

-- name: CreateCharacter :one
INSERT INTO characters (
    owner_id, name, race, subrace, background, classes, alignment, xp,
    ability_method, abilities, ability_adjust, skills, inventory, spells, currency,
    hp_current, hp_temp, hp_max_override, ac_bonus,
    story, appearance, personality, notes, choices
) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8,
    $9, $10, $11, $12, $13, $14, $15,
    $16, $17, $18, $19,
    $20, $21, $22, $23, $24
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
UPDATE characters c SET photo = $2, updated_at = now()
FROM (SELECT photo AS old_photo FROM characters WHERE id = $1) old
WHERE c.id = $1
RETURNING old.old_photo;

-- name: DeleteCharacter :one
DELETE FROM characters WHERE id = $1 RETURNING photo;

-- name: ListRuleEntries :many
-- Carrega no cache do motor só os tipos que ele usa. Ordem: outros livros,
-- depois SRD, depois mesa — no cache, o último a entrar vence.
SELECT kind, slug, data
FROM compendium_entries
WHERE kind = ANY(sqlc.arg(kinds)::text[])
ORDER BY CASE source WHEN 'mesa' THEN 2 WHEN 'srd-5.1' THEN 1 ELSE 0 END, kind, slug;
