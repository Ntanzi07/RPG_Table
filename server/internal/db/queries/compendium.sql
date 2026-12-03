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
  -- "levels" (fighter-1…20) são tabelas internas: aparecem dentro da página da
  -- classe (tabela de progressão), não soltas na lista. Só com kind=levels explícito.
  AND (sqlc.narg(kind)::text IS NOT NULL OR kind <> 'levels')
  AND (sqlc.narg(source)::text IS NULL OR source = sqlc.narg(source))
  -- Filtros por tipo (compendium/filters.go): "o meta contém {...}" e faixa de ND.
  AND (sqlc.narg(filter)::jsonb IS NULL OR meta @> sqlc.narg(filter)::jsonb)
  AND (sqlc.narg(cr_min)::numeric IS NULL OR (meta->>'cr')::numeric >= sqlc.narg(cr_min)::numeric)
  AND (sqlc.narg(cr_max)::numeric IS NULL OR (meta->>'cr')::numeric <= sqlc.narg(cr_max)::numeric)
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
    name -- conteúdo em inglês (ADR 0026): ordem alfabética pelo nome que aparece na tela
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
WHERE kind <> 'levels' -- ver SearchEntries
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

-- name: Facets :many
-- Valores existentes (com contagem) de alguns campos do meta de um tipo — as
-- opções dos filtros. Campo lista (ex.: classes da magia) conta cada item.
SELECT f.key::text AS key, f.val::text AS val, count(*) AS total
FROM compendium_entries e,
LATERAL (
    SELECT t.k AS key, t.v AS val
    FROM jsonb_each_text(e.meta) AS t(k, v)
    WHERE jsonb_typeof(e.meta -> t.k) IN ('string', 'number', 'boolean')
    UNION ALL
    SELECT a.k, x.v
    FROM jsonb_each(e.meta) AS a(k, j),
         jsonb_array_elements_text(CASE WHEN jsonb_typeof(a.j) = 'array' THEN a.j ELSE '[]'::jsonb END) AS x(v)
) AS f
WHERE e.kind = sqlc.arg(kind) AND f.key = ANY(sqlc.arg(keys)::text[])
GROUP BY 1, 2;
