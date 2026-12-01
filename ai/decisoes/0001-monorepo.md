# 0001 — Monorepo `server/` + `web/`

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
Um dev só; front e back evoluem juntos e são entregues juntos.

## Opções consideradas
- **Monorepo:** um lugar só, mudanças de API e tela no mesmo commit.
- **Dois repositórios:** só compensa com times ou deploys separados.

## Decisão
Um repositório: `server/` (Go), `web/` (React), `docs/`, `ai/`.

## Consequências
Simples de manter. Se um dia separar os deploys, divide as pastas.
