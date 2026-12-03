-- Sub-raças do Pacote Nysara viraram as conhecidas do D&D com nomes trocados
-- (pedido do Nathan, 2026-12-02). Fichas com sub-raça antiga vão para a equivalente
-- mais próxima (mesmo atributo); as "linhagens" de raças sem sub-raça no D&D
-- (draconato, meio-elfo, meio-orc, humano, tiferino) somem: a ficha fica sem sub-raça.

-- +goose Up
WITH s(old, new) AS (VALUES
    ('grey-forge-dwarf', 'stoneborn-dwarf'), ('deep-rift-dwarf', 'hill-dwarf'),
    ('star-elf', 'sylvan-elf'), ('ash-elf', 'shadow-elf'),
    ('emberfoot-halfling', 'sturdyfoot-halfling'), ('rift-wanderer-halfling', 'lightfoot-halfling'),
    ('glassmaker-gnome', 'woodland-gnome'), ('echoing-gnome', 'rock-gnome'),
    ('ashscale-dragonborn', ''), ('star-dragonborn', ''), ('borderland-half-elf', ''), ('ashen-half-elf', ''),
    ('chainbreaker-half-orc', ''), ('emberblood-half-orc', ''), ('riftborn-human', ''), ('ash-city-human', ''),
    ('rift-tiefling', ''), ('cold-ash-tiefling', '')
)
UPDATE characters c SET subrace = s.new FROM s WHERE c.subrace = s.old;

-- +goose Down
SELECT 1;
