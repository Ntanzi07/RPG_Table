-- Imagem de fundo da tela de entrada (ADR 0037). Tabela de UMA linha, como table_state.

-- +goose Up
CREATE TABLE app_settings (
    id               integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    login_image      text    NOT NULL DEFAULT '', -- arquivo em UPLOAD_DIR; vazio = fundo liso
    login_image_x    integer NOT NULL DEFAULT 50 CHECK (login_image_x BETWEEN 0 AND 100),
    login_image_y    integer NOT NULL DEFAULT 50 CHECK (login_image_y BETWEEN 0 AND 100),
    login_image_zoom integer NOT NULL DEFAULT 100 CHECK (login_image_zoom BETWEEN 100 AND 300)
);
INSERT INTO app_settings (id) VALUES (1);

-- +goose Down
DROP TABLE app_settings;
