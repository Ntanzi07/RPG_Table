# 0023 — Mundo (wiki da campanha)

- **Status:** Aceita
- **Data:** 2026-11-30

## Decisões
- **Tabela `world_entries`** (migração `00010`), 5 tipos: `place`, `faction`, `npc`, `event`,
  `lore`. Título, resumo, imagem (uploads, 5 MB), texto **Markdown**.
- **Hierarquia** `parent_id` ("dentro de", `ON DELETE SET NULL`): caminho (breadcrumbs) por
  `WITH RECURSIVE` subindo até a raiz (limite 20); **ciclos barrados** no servidor com
  `WITH RECURSIVE` descendo (`WorldIsDescendant`) + `CHECK (parent_id <> id)`.
- **Links de wiki** `[[Título]]` / `[[slug|texto]]`: ao salvar, o servidor extrai os alvos
  (slugificados) para `links text[]` com **índice GIN** → "Mencionado em" é uma consulta
  indexada (`links && ARRAY[slug, slugify(título)]`). No front (`components/Markdown.tsx`) o
  `[[...]]` só vira link se a entrada é visível para quem lê; senão, texto puro.
- **Slug** gerado do título na criação e **estável** (renomear não quebra links); repetido →
  `-2`, `-3`. `slugify` igual no Go e no TS (`lib/slug.ts`).
- **Segredos (mesma regra da névoa)**: tudo nasce `revealed = false`. Jogador: lista só
  reveladas; entrada secreta → **404 igual a inexistente** (não vaza existência); ancestrais,
  filhos e "mencionado em" filtrados. Bloco **`master`** (notas secretas, `map_id`, ficha de
  combate = monstro do compêndio) **só é montado para o mestre** — não é escondido no front.
- **Markdown** com `react-markdown` (não interpreta HTML cru → sem XSS); links internos viram
  `<Link>` do React Router.
- **Não escrevemos a lore do Nathan**: cada tipo tem um **modelo de seções** (`kinds.ts`) para
  preencher (NPC: Aparência, Personalidade, O que quer, Ganchos de aventura).
- Rotas: `GET /api/world[?kind&q]`, `GET /api/world/{slug}` (todos, filtrado);
  `POST`, `PUT /{slug}`, `PATCH /{slug} {revealed}`, `DELETE`, `POST /{slug}/image` (mestre).
  Telas: `/mundo` (abas por tipo, busca, revelar no cartão), `/mundo/:slug`, `/mundo/nova`,
  `/mundo/:slug/editar` (prévia do Markdown, "só o mestre", mapa e ficha de combate).

## Ideias
- Avisar os jogadores ao vivo quando algo é revelado (WS + toast).
- Revelar só uma parte do texto (seções secretas dentro do corpo).
- Linha do tempo para eventos; mapa-múndi com pinos ligando aos lugares.
