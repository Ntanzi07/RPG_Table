-- Antecedentes do Pacote Nysara viraram os clássicos do D&D com nomes simples
-- (pedido do Nathan, 2026-12-02). Cada um antigo tem um equivalente direto; fichas e
-- regras da casa (source='mesa') com o slug antigo passam a apontar para o novo.
-- O mapa vai num VALUES por UPDATE (não em tabela temporária: o sqlc a viraria modelo Go).

-- +goose Up
WITH s(old, new) AS (VALUES
    ('rift-smuggler', 'thief'), ('ember-guild-artisan', 'burgher'), ('chainbreaker-veteran', 'soldier'),
    ('ash-archivist', 'scholar'), ('exile-of-the-burned-court', 'noble'), ('rift-hermit', 'hermit'),
    ('cinder-river-boatman', 'sailor'), ('cinder-street-orphan', 'urchin'), ('wandering-minstrel', 'entertainer'),
    ('wildland-outcast', 'outlander'), ('soul-debtor', 'charlatan'), ('ashfield-tiller', 'villager')
)
UPDATE characters c SET background = s.new FROM s WHERE c.background = s.old;

WITH s(old, new) AS (VALUES
    ('rift-smuggler', 'thief'), ('ember-guild-artisan', 'burgher'), ('chainbreaker-veteran', 'soldier'),
    ('ash-archivist', 'scholar'), ('exile-of-the-burned-court', 'noble'), ('rift-hermit', 'hermit'),
    ('cinder-river-boatman', 'sailor'), ('cinder-street-orphan', 'urchin'), ('wandering-minstrel', 'entertainer'),
    ('wildland-outcast', 'outlander'), ('soul-debtor', 'charlatan'), ('ashfield-tiller', 'villager')
)
UPDATE compendium_entries ce SET slug = s.new FROM s
WHERE ce.source = 'mesa' AND ce.kind = 'backgrounds' AND ce.slug = s.old;

-- +goose Down
SELECT 1;
