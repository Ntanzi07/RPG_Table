# 0009 — Organização do backend: `cmd/` + `internal/`

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
Na Parte 1 havia só `server/main.go`. Com banco, config e HTTP, um arquivo só vira bagunça.

## Decisão
```
server/
  cmd/api/            main: só liga os fios (config → banco → migrações → HTTP)
  internal/config/    lê variáveis de ambiente
  internal/db/        conexão (com retry) e migrações
    migrations/       .sql do goose
    queries/          .sql do sqlc
    sqlc/             código gerado (não editar)
  internal/httpapi/   rotas e handlers; dependências via struct Server
```
- `internal/` impede que outros módulos importem esses pacotes (regra do compilador Go).
- Sem variáveis globais: os handlers recebem o pool/queries pela struct `Server`.
- Configuração só por variáveis de ambiente (`ADDR`, `DATABASE_URL`, `PUBLIC_URL`).

## Consequências
Rodar com `go run ./cmd/api` (não mais `go run .`). Pacotes por camada técnica por
enquanto; se crescer muito, reorganizar por domínio (fichas, mapas...).
