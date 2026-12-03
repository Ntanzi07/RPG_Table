-- Linha do tempo do Mundo (ADR 0029). A lore vira uma história contada em
-- capítulos e os eventos ficam DENTRO de cada capítulo (parent_id), em ordem.
--   position: ordem entre irmãos (mesma campanha, mesmo "dentro de", mesmo tipo).
--   period:   "quando" no mundo do jogo, texto livre ("Dia 1", "Ano 312").

-- +goose Up
ALTER TABLE world_entries
    ADD COLUMN position integer NOT NULL DEFAULT 0,
    ADD COLUMN period   text    NOT NULL DEFAULT '' CHECK (length(period) <= 80);

-- O que já existe ganha a ordem em que foi criado.
UPDATE world_entries w SET position = o.n
FROM (SELECT id, row_number() OVER (PARTITION BY campaign_id, parent_id, kind ORDER BY created_at, title) AS n
      FROM world_entries) o
WHERE o.id = w.id;

CREATE INDEX world_order_idx ON world_entries (campaign_id, parent_id, kind, position);

-- +goose Down
DROP INDEX world_order_idx;
ALTER TABLE world_entries DROP COLUMN period, DROP COLUMN position;
