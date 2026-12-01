# 0008 — Acesso ao banco: pgx + sqlc + goose

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
Com Postgres (0005), precisamos de driver, forma de escrever queries e migrações.

## Opções consideradas
- **Driver:** `pgx/v5` (nativo, pool próprio, mais rápido) vs `database/sql` + `lib/pq` (em manutenção).
- **Queries:** SQL à mão vs **sqlc** (SQL → código Go tipado) vs GORM (ORM, esconde o SQL).
- **Migrações:** **goose** (arquivos `.sql`, API de biblioteca simples) vs golang-migrate.

## Decisão
- `pgx/v5` com `pgxpool` (máx. 10 conexões).
- `sqlc`: queries em `server/internal/db/queries/*.sql`, código gerado em
  `server/internal/db/sqlc/` — **commitado** (o Docker não precisa do sqlc).
  O sqlc lê o schema direto das migrações do goose.
- `goose`: migrações em `server/internal/db/migrations/NNNNN_nome.sql`, **embutidas no
  binário** (`go:embed`) e aplicadas automaticamente quando a API sobe (`goose.NewProvider`,
  sem estado global). O goose fala `database/sql`; a ponte é `pgx/v5/stdlib.OpenDBFromPool`.

## Consequências
- Fluxo para mudar o banco: nova migração → ajustar queries → `sqlc generate` → usar no código.
- **Nunca editar uma migração já aplicada**; sempre criar uma nova.
- Regras de integridade ficam no banco quando possível (ex.: índice único parcial
  garante um só mestre; índice em `lower(username)` evita nomes duplicados).
- Versões fixadas para Go 1.24 (`pgx v5.7.6`, `goose v3.26.0`); as mais novas exigem Go 1.25.
