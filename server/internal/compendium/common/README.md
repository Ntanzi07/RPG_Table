# Common Pack

Conteúdo **original** da mesa (ADR 0024; chamava-se Pacote Nysara): sub-raças, traços e subclasses no formato do
SRD (5e-database), para o motor de regras e o criador guiado funcionarem sem código novo.
Catálogo para leitura: `docs/common-pack.md`.

**Em inglês** (ADR 0026), como o SRD: nomes, textos e slugs. Glossário: Fenda = Rift,
Brasa = Ember, Cinza = Ash; distâncias em pés.

## Arquivos
- `backgrounds.json` — 12 antecedentes. Edite direto no JSON, como os outros arquivos;
  `proficiency_choices` = ferramenta/instrumento/jogo à escolha. Slugs de perícia/ferramenta/item
  precisam existir no compêndio (o `go test ./internal/rules/` confere).
- `subraces.json` + `traits.json` — 5 sub-raças conhecidas do D&D com nomes trocados (`speed` opcional) e os traços delas (o traço aponta de volta para a sub-raça).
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
