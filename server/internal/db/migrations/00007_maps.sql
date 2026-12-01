-- Mapas e o "mapa ativo" da mesa (Parte 9, ADR 0018).

-- +goose Up
CREATE TABLE maps (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name          text        NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    image         text        NOT NULL,               -- arquivo em UPLOAD_DIR
    width         integer     NOT NULL CHECK (width > 0),
    height        integer     NOT NULL CHECK (height > 0),
    grid_size     real        NOT NULL DEFAULT 70 CHECK (grid_size BETWEEN 10 AND 500), -- px por quadrado
    grid_offset_x real        NOT NULL DEFAULT 0,
    grid_offset_y real        NOT NULL DEFAULT 0,
    show_grid     boolean     NOT NULL DEFAULT true,
    feet_per_cell integer     NOT NULL DEFAULT 5 CHECK (feet_per_cell > 0),
    diagonal      text        NOT NULL DEFAULT '5e' CHECK (diagonal IN ('5e', 'alt')),
    view          jsonb       NOT NULL DEFAULT '{}',  -- câmera da mesa: {cx, cy, zoom}
    state         jsonb       NOT NULL DEFAULT '{}',  -- tokens e névoa (Partes 11 e 12)
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Tabela de UMA linha só: o CHECK impede uma segunda (singleton no banco).
CREATE TABLE table_state (
    id            integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    active_map_id uuid REFERENCES maps (id) ON DELETE SET NULL -- apagar o mapa ativo deixa a mesa vazia
);
INSERT INTO table_state (id) VALUES (1);

-- +goose Down
DROP TABLE table_state;
DROP TABLE maps;
