-- Campanhas (ADR 0028): cada campanha tem o próprio MUNDO, os próprios MAPAS e
-- os HERÓIS que participam. O compêndio (SRD, pacotes, conteúdo da mesa) vale
-- para todas. Uma campanha fica ATIVA por vez (table_state, a linha única que
-- já guarda o mapa ativo): mundo e mapas que a API mostra são os da ativa.
--
-- campaign_id tem DEFAULT active_campaign(): os INSERTs que já existem
-- (criar entrada do mundo, enviar mapa, criar ficha) caem na campanha ativa
-- sem mudar uma linha de Go.

-- +goose Up
CREATE TABLE campaigns (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    name       text        NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    summary    text        NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- A campanha que existe desde já recebe tudo o que foi criado antes.
INSERT INTO campaigns (name, summary)
VALUES ('Nysara Hell', 'Um inferno nascido de uma Fenda entre dimensões.');

ALTER TABLE table_state ADD COLUMN active_campaign_id uuid REFERENCES campaigns (id);
UPDATE table_state SET active_campaign_id = (SELECT id FROM campaigns LIMIT 1);
ALTER TABLE table_state ALTER COLUMN active_campaign_id SET NOT NULL;

-- STABLE: dentro de uma consulta o valor não muda (o planejador pode calcular uma vez).
-- +goose StatementBegin
CREATE FUNCTION active_campaign() RETURNS uuid
LANGUAGE sql STABLE AS $$
    SELECT active_campaign_id FROM table_state WHERE id = 1
$$;
-- +goose StatementEnd

-- Mundo: apagar a campanha não pode levar a lore junto sem querer (RESTRICT).
ALTER TABLE world_entries ADD COLUMN campaign_id uuid REFERENCES campaigns (id) ON DELETE RESTRICT;
UPDATE world_entries SET campaign_id = active_campaign();
ALTER TABLE world_entries ALTER COLUMN campaign_id SET NOT NULL,
                          ALTER COLUMN campaign_id SET DEFAULT active_campaign();
-- O mesmo nome de lugar pode existir em duas campanhas.
ALTER TABLE world_entries DROP CONSTRAINT world_entries_slug_key;
ALTER TABLE world_entries ADD CONSTRAINT world_entries_campaign_slug_key UNIQUE (campaign_id, slug);

ALTER TABLE maps ADD COLUMN campaign_id uuid REFERENCES campaigns (id) ON DELETE RESTRICT;
UPDATE maps SET campaign_id = active_campaign();
ALTER TABLE maps ALTER COLUMN campaign_id SET NOT NULL,
                 ALTER COLUMN campaign_id SET DEFAULT active_campaign();
CREATE INDEX maps_campaign_idx ON maps (campaign_id);

-- Heróis: a ficha é do jogador; a campanha é onde ela está jogando agora.
-- NULL = fora de campanha (personagem guardado). Apagar a campanha não apaga fichas.
ALTER TABLE characters ADD COLUMN campaign_id uuid REFERENCES campaigns (id) ON DELETE SET NULL;
UPDATE characters SET campaign_id = active_campaign();
ALTER TABLE characters ALTER COLUMN campaign_id SET DEFAULT active_campaign();
CREATE INDEX characters_campaign_idx ON characters (campaign_id);

-- +goose Down
ALTER TABLE characters DROP COLUMN campaign_id;
DROP INDEX maps_campaign_idx;
ALTER TABLE maps DROP COLUMN campaign_id;
ALTER TABLE world_entries DROP CONSTRAINT world_entries_campaign_slug_key;
ALTER TABLE world_entries DROP COLUMN campaign_id;
ALTER TABLE world_entries ADD CONSTRAINT world_entries_slug_key UNIQUE (slug);
DROP FUNCTION active_campaign();
ALTER TABLE table_state DROP COLUMN active_campaign_id;
DROP TABLE campaigns;
