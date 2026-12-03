-- Dois tipos de mapa (pedido do Nathan, plano E parte 6):
--   battle = mapa de MESA: grid, tokens, névoa, câmera (o que já existia);
--   scene  = imagem do LUGAR: fundo de roleplay para os jogadores saberem onde estão.
--            Na mesa aparece inteira, sem grid/tokens/névoa; destacar a sala fica com o mestre.

-- +goose Up
ALTER TABLE maps ADD COLUMN kind text NOT NULL DEFAULT 'battle' CHECK (kind IN ('battle', 'scene'));

-- +goose Down
ALTER TABLE maps DROP COLUMN kind;
