# Pacote Nysara

Conteúdo **original** da mesa (ADR 0024): sub-raças, traços e subclasses no formato do
SRD (5e-database), para o motor de regras e o criador guiado funcionarem sem código novo.
Catálogo para leitura: `docs/pacote-nysara.md`.

## Arquivos
- `subraces.json` + `traits.json` — sub-raças e os traços delas (o traço aponta de volta para a sub-raça).
- `subclasses-<classe>.json` — 3 subclasses por classe, com os recursos **dentro** (`features`),
  proficiências (`proficiencies`) e magias de domínio/juramento/patrono (`spells`).

Cada arquivo é `{"kind": "<tipo>", "entries": [...]}`.

## Editar
1. Edite o JSON (o texto é livre; mantenha `index` estável — fichas apontam para ele).
2. Rode `go test ./internal/rules/` em `server/`: o teste confere níveis de subclasse,
   magias (existem e são do círculo certo), proficiências e referências.
3. Suba a API: ela percebe que o arquivo mudou (hash) e reimporta sozinha.

Ajuste só para a sua mesa, sem mexer aqui? Crie pelo app (Mestre → Conteúdo da mesa) uma
entrada com o **mesmo slug**: a da mesa vence; apagá-la volta à original.
