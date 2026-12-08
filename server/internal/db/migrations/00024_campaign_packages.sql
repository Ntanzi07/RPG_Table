-- Pacotes por campanha (ADR 0040). O SRD é a base e vale sempre; o mestre escolhe os outros
-- pacotes. O conteúdo da mesa passa a ser de UMA campanha.

-- +goose Up
-- Campanha nova nasce com o SRD e o Pacote Nysara (os antecedentes clássicos estão nele).
ALTER TABLE campaigns ADD COLUMN packages text[] NOT NULL DEFAULT '{nysara}';
-- As que já existem continuam com tudo o que viam.
UPDATE campaigns SET packages = (SELECT coalesce(array_agg(source ORDER BY source), '{nysara}')
                                 FROM compendium_sources WHERE source <> 'srd-5.1');

-- RESTRICT: apagar a campanha não pode levar junto, calado, o que o mestre escreveu.
ALTER TABLE compendium_entries ADD COLUMN campaign_id uuid REFERENCES campaigns (id) ON DELETE RESTRICT;
ALTER TABLE compendium_entries DROP CONSTRAINT compendium_entries_kind_source_slug_key;
-- Todas as campanhas usavam o mesmo conteúdo da mesa: a mais antiga fica com ele e as outras
-- ganham uma cópia, para nenhuma ficha perder a raça ou o item que usa.
UPDATE compendium_entries SET campaign_id = (SELECT id FROM campaigns ORDER BY created_at, id LIMIT 1) WHERE source = 'mesa';
INSERT INTO compendium_entries (kind, slug, name, name_pt, source, meta, data, data_pt, private, campaign_id)
SELECT e.kind, e.slug, e.name, e.name_pt, e.source, e.meta, e.data, e.data_pt, e.private, c.id
FROM compendium_entries e JOIN campaigns c ON c.id <> e.campaign_id
WHERE e.source = 'mesa';
-- NULLS NOT DISTINCT: nos pacotes campaign_id é nulo, e (tipo, fonte, slug) continua único.
ALTER TABLE compendium_entries
    ADD CONSTRAINT compendium_entries_unique UNIQUE NULLS NOT DISTINCT (kind, source, slug, campaign_id),
    ADD CONSTRAINT compendium_entries_mesa_check CHECK ((source = 'mesa') = (campaign_id IS NOT NULL));
CREATE INDEX compendium_campaign_idx ON compendium_entries (campaign_id) WHERE campaign_id IS NOT NULL;

-- +goose Down
DELETE FROM compendium_entries e USING compendium_entries o
WHERE e.source = 'mesa' AND o.source = 'mesa' AND o.kind = e.kind AND o.slug = e.slug AND o.id < e.id;
ALTER TABLE compendium_entries
    DROP CONSTRAINT compendium_entries_unique,
    DROP CONSTRAINT compendium_entries_mesa_check,
    DROP COLUMN campaign_id,
    ADD CONSTRAINT compendium_entries_kind_source_slug_key UNIQUE (kind, source, slug);
ALTER TABLE campaigns DROP COLUMN packages;
