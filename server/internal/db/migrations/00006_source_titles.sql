-- Nome legível de cada fonte do compêndio ("Tome of Beasts 2"), para filtros e telas.
-- +goose Up
ALTER TABLE compendium_sources ADD COLUMN title text NOT NULL DEFAULT '';
-- +goose Down
ALTER TABLE compendium_sources DROP COLUMN title;
