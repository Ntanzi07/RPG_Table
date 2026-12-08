-- Uma mesa por campanha (ADR 0039). Antes havia UMA mesa no site: uma campanha ativa,
-- um mestre, um mapa em jogo. Agora cada campanha tem o seu mestre, os seus participantes
-- e a sua mesa, e cada pessoa entra na campanha que quiser (a requisição diz qual).

-- +goose Up
-- master_id nulo só existe antes da primeira conta (o setup adota as campanhas sem mestre).
-- RESTRICT: apagar a conta de quem mestra exige passar a campanha antes.
ALTER TABLE campaigns
    ADD COLUMN master_id       uuid REFERENCES users (id) ON DELETE RESTRICT,
    ADD COLUMN active_map_id   uuid REFERENCES maps (id) ON DELETE SET NULL,
    ADD COLUMN active_scene_id uuid REFERENCES world_entries (id) ON DELETE SET NULL;
CREATE INDEX campaigns_master_idx ON campaigns (master_id);

-- Quem joga (o mestre não entra aqui: ele já está em master_id).
CREATE TABLE campaign_members (
    campaign_id uuid        NOT NULL REFERENCES campaigns (id) ON DELETE CASCADE,
    user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    added_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (campaign_id, user_id)
);
CREATE INDEX campaign_members_user_idx ON campaign_members (user_id);

-- O que já existia: o mestre atual (ou o admin) fica com as campanhas, a mesa continua com
-- o que estava nela, e todas as contas seguem vendo as campanhas que já viam.
UPDATE campaigns SET master_id = (SELECT id FROM users WHERE is_master OR is_admin ORDER BY is_master DESC LIMIT 1);
UPDATE campaigns c SET active_map_id = t.active_map_id, active_scene_id = t.active_scene_id
FROM table_state t WHERE t.active_campaign_id = c.id;
INSERT INTO campaign_members (campaign_id, user_id)
SELECT c.id, u.id FROM campaigns c CROSS JOIN users u WHERE u.id IS DISTINCT FROM c.master_id;

ALTER TABLE world_entries ALTER COLUMN campaign_id DROP DEFAULT;
ALTER TABLE maps ALTER COLUMN campaign_id DROP DEFAULT;
ALTER TABLE characters ALTER COLUMN campaign_id DROP DEFAULT;
DROP FUNCTION active_campaign();
DROP TABLE table_state;
DROP INDEX users_single_master_idx;
ALTER TABLE users DROP COLUMN is_master;

-- +goose Down
ALTER TABLE users ADD COLUMN is_master boolean NOT NULL DEFAULT false;
UPDATE users SET is_master = true WHERE id = (SELECT master_id FROM campaigns ORDER BY created_at LIMIT 1);
CREATE UNIQUE INDEX users_single_master_idx ON users (is_master) WHERE is_master;
CREATE TABLE table_state (
    id                 integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    active_map_id      uuid REFERENCES maps (id) ON DELETE SET NULL,
    active_campaign_id uuid NOT NULL REFERENCES campaigns (id),
    active_scene_id    uuid REFERENCES world_entries (id) ON DELETE SET NULL
);
INSERT INTO table_state (active_map_id, active_campaign_id, active_scene_id)
SELECT active_map_id, id, active_scene_id FROM campaigns ORDER BY created_at LIMIT 1;
-- +goose StatementBegin
CREATE FUNCTION active_campaign() RETURNS uuid
LANGUAGE sql STABLE AS $$
    SELECT active_campaign_id FROM table_state WHERE id = 1
$$;
-- +goose StatementEnd
ALTER TABLE world_entries ALTER COLUMN campaign_id SET DEFAULT active_campaign();
ALTER TABLE maps ALTER COLUMN campaign_id SET DEFAULT active_campaign();
ALTER TABLE characters ALTER COLUMN campaign_id SET DEFAULT active_campaign();
DROP TABLE campaign_members;
ALTER TABLE campaigns DROP COLUMN active_scene_id, DROP COLUMN active_map_id, DROP COLUMN master_id;
