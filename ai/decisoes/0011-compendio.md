# 0011 — Compêndio: SRD 5.1 embutido, tabela genérica com JSONB

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
O Nathan quer "o livro dentro do app": magias, monstros, itens, classes, raças,
com descrição e atributos, para auto-preencher fichas e mostrar o que cada coisa faz.

## Decisões
- **Regras de 2014 (SRD 5.1).** É o "5.0" que o grupo conhece.
- **Fonte dos dados:** projeto 5e-database (MIT), pastas `src/2014/en` e `src/2014/pt-BR`,
  copiadas para `server/internal/compendium/srd/` e **embutidas no binário**.
  Commit e créditos em `srd/NOTICE.md` (CC-BY-4.0 exige atribuição) — servido em
  `GET /api/compendium/credits`.
- **Importação automática ao subir:** hash dos JSONs embutidos vs `compendium_sources.version`.
  Igual → não faz nada. Diferente → upsert de tudo numa transação (`:batchexec` do sqlc,
  um ida-e-volta) e remove entradas que sumiram. ~2.300 entradas em ~0,4 s.
- **Tabela genérica** `compendium_entries(kind, slug, name, name_pt, source, meta, data, data_pt, private)`.
  - `kind` = nome do arquivo/URL do 5e-database (`spells`, `monsters`, `magic-items`...).
  - `slug` = `index` do 5e-database. Referências nos dados têm `url` no formato
    `/api/2014/{kind}/{slug}` → o front converte para `/api/compendium/{kind}/{slug}`.
  - `meta` = poucos campos por tipo para listas (nível/escola, ND, raridade, custo...).
  - JSONB vira `json.RawMessage` no Go (override no `sqlc.yaml`): vai direto para a resposta.
- **Idioma:** conteúdo em inglês; `name_pt`/`data_pt` preenchidos onde o 5e-database tem
  pt-BR (raças, perícias, condições, idiomas, alinhamentos, escolas de magia...).
  Tradução dos demais nomes fica para depois.
- **Busca:** `pg_trgm` + `unaccent` com função `search_norm()` IMMUTABLE e índices GIN
  de trigramas em `name` e `name_pt` ("anao" acha "Anão"). Paginação com
  `count(*) OVER ()`.

## Alternativa rejeitada
Uma tabela por tipo (spells, monsters...): ~15 tabelas para dados muito aninhados
(ações de monstro, opções de equipamento). JSONB é o caso de uso certo para documentos.
A **ficha do jogador** (Parte 5) terá colunas próprias e referenciará o compêndio por `kind/slug`.

## Consequências
- Validação de conteúdo da "mesa" (formulários) será no Go, por tipo.
- Se a mesma entrada existir em duas fontes, `GetEntry` prefere a da `mesa`.
- Paginação: offset além do total devolve `total: 0` (limitação aceita da window function).
