-- O "Pacote Nysara" passa a se chamar Common Pack, e entra o Pacote Original (ADR 0041).

-- +goose Up
UPDATE compendium_entries SET source = 'common' WHERE source = 'nysara';
UPDATE compendium_sources SET source = 'common', title = 'Common Pack' WHERE source = 'nysara';
-- Todas as campanhas ganham o Pacote Original ligado; o mestre desliga se não quiser.
UPDATE campaigns SET packages = array_append(array_replace(packages, 'nysara', 'common'), 'original');
ALTER TABLE campaigns ALTER COLUMN packages SET DEFAULT '{common,original}';

-- +goose Down
DELETE FROM compendium_entries WHERE source = 'original';
DELETE FROM compendium_sources WHERE source = 'original';
ALTER TABLE campaigns ALTER COLUMN packages SET DEFAULT '{nysara}';
UPDATE campaigns SET packages = array_remove(array_replace(packages, 'common', 'nysara'), 'original');
UPDATE compendium_sources SET source = 'nysara' WHERE source = 'common';
UPDATE compendium_entries SET source = 'nysara' WHERE source = 'common';
