-- Compêndio (ADR 0011).

-- name: GetSourceVersion :one
SELECT version FROM compendium_sources WHERE source = $1;

-- name: SetSourceVersion :exec
INSERT INTO compendium_sources (source, version, entries, title)
VALUES ($1, $2, $3, $4)
ON CONFLICT (source) DO UPDATE
SET version = EXCLUDED.version, entries = EXCLUDED.entries, title = EXCLUDED.title, imported_at = now();

-- name: ListSources :many
SELECT source, title, entries FROM compendium_sources ORDER BY source;

-- name: UpsertEntry :batchexec
-- :batchexec → o sqlc gera uma função que manda VÁRIAS linhas num único
-- ida-e-volta ao banco (pgx.Batch). ~2.300 linhas em uma viagem, não 2.300.
-- ON CONFLICT mantém o mesmo id quando a entrada já existe.
INSERT INTO compendium_entries (kind, slug, name, name_pt, source, meta, data, data_pt, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
ON CONFLICT (kind, source, slug) DO UPDATE
SET name = EXCLUDED.name,
    name_pt = EXCLUDED.name_pt,
    meta = EXCLUDED.meta,
    data = EXCLUDED.data,
    data_pt = EXCLUDED.data_pt,
    updated_at = now();

-- name: DeleteStaleEntries :execrows
-- Entradas que sumiram da nova versão da fonte (não foram tocadas nesta importação).
DELETE FROM compendium_entries WHERE source = $1 AND updated_at < $2;

-- name: SearchEntries :many
-- count(*) OVER () = total de resultados SEM o LIMIT (para paginação),
-- calculado na mesma query. "Window function".
SELECT id, kind, slug, name, name_pt, source, meta,
       count(*) OVER () AS total
FROM compendium_entries
WHERE (sqlc.narg(kind)::text IS NULL OR kind = sqlc.narg(kind))
  AND (sqlc.narg(source)::text IS NULL OR source = sqlc.narg(source))
  AND (sqlc.narg(q)::text IS NULL
       OR search_norm(name) LIKE '%' || search_norm(sqlc.narg(q)) || '%'
       OR search_norm(name_pt) LIKE '%' || search_norm(sqlc.narg(q)) || '%')
ORDER BY
    -- Relevância: nome exato > começa com > contém. Sem isso, buscar
    -- "chain mail" trazia primeiro "Barding: Chain Mail" (armadura de cavalo!).
    CASE
        WHEN sqlc.narg(q)::text IS NULL THEN 0
        WHEN search_norm(name) = search_norm(sqlc.narg(q))
          OR search_norm(name_pt) = search_norm(sqlc.narg(q)) THEN 0
        WHEN search_norm(name) LIKE search_norm(sqlc.narg(q)) || '%'
          OR search_norm(name_pt) LIKE search_norm(sqlc.narg(q)) || '%' THEN 1
        ELSE 2
    END,
    coalesce(name_pt, name)
LIMIT sqlc.arg(lim) OFFSET sqlc.arg(off);

-- name: GetEntry :one
-- Se houver a mesma entrada em mais de uma fonte: mesa > SRD > demais livros.
SELECT id, kind, slug, name, name_pt, source, meta, data, data_pt, private
FROM compendium_entries
WHERE kind = $1 AND slug = $2
ORDER BY CASE source WHEN 'mesa' THEN 0 WHEN 'srd-5.1' THEN 1 ELSE 2 END
LIMIT 1;

-- name: CountByKind :many
SELECT kind, count(*) AS total
FROM compendium_entries
GROUP BY kind
ORDER BY kind;

-- ---------- conteúdo da mesa (Parte 8, ADR 0016) ----------

-- name: CreateMesaEntry :one
INSERT INTO compendium_entries (kind, slug, name, source, meta, data, private)
VALUES ($1, $2, $3, 'mesa', $4, $5, true)
RETURNING id, kind, slug, name, name_pt, source, meta, data, data_pt, private;

-- name: UpdateMesaEntry :one
UPDATE compendium_entries
SET name = $2, meta = $3, data = $4, updated_at = now()
WHERE id = $1 AND source = 'mesa'
RETURNING id, kind, slug, name, name_pt, source, meta, data, data_pt, private;

-- name: GetMesaEntry :one
SELECT id, kind, slug FROM compendium_entries WHERE id = $1 AND source = 'mesa';

-- name: DeleteMesaEntry :execrows
DELETE FROM compendium_entries WHERE id = $1 AND source = 'mesa';

-- name: MesaSlugExists :one
SELECT EXISTS (SELECT 1 FROM compendium_entries WHERE kind = $1 AND slug = $2 AND source = 'mesa');

-- name: SRDEntryExists :one
SELECT EXISTS (SELECT 1 FROM compendium_entries WHERE kind = $1 AND slug = $2 AND source <> 'mesa');
