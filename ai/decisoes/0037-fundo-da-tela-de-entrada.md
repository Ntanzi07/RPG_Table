# 0037 — Imagem de fundo e versão na tela de entrada

- **Status:** Aceita (complementa as ADRs 0014 e 0036)
- **Data:** 2026-12-07

## Contexto
Nathan pediu uma imagem de fundo no login, o lado do formulário como vidro embaçado, a versão do app e um lugar
para trocar a imagem.

## Decisão
- **Imagem guardada com os dados, não no código.** O repositório é público e a arte pode ser de terceiros
  (DESIGN.md §6, ADR 0012). O arquivo vai para `uploads`; nome, centro e zoom ficam em `app_settings` (uma linha
  só, migração 00022). Sem imagem, o fundo é liso.
- **Troca em `/admin`**, só o admin, com o mesmo `FocusPicker` do Mundo (agora em `components/`).
  `GET /api/health` entrega a imagem, porque a tela aparece antes do login.
- **Vidro** com `backdrop-filter`. O `contrast()` baixo aproxima claro e escuro: imagem escura não vira um painel
  preto e imagem clara ainda deixa ler o texto.
- **Versão** vem do `version` de `web/package.json`. Começa em 4.0.0, seguindo os commits v1, v2 e v3.

## Consequências
- Cada servidor (PC, notebook) tem a própria imagem: enviar uma vez em cada.
- A cada versão nova, subir o número em `web/package.json`: `npm version 4.1.0 --no-git-tag-version`, dentro de `web/`.
