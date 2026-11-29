# Decisões de arquitetura

Registro curto de cada decisão: contexto, escolha, e o que abrimos mão.

## 001 — Monorepo `server/` + `web/`
- **Contexto:** um dev só, front e back evoluem juntos.
- **Decisão:** um repositório com duas pastas.
- **Trade-off:** se um dia virar dois times/deploys separados, divide.

## 002 — Backend com `net/http` da biblioteca padrão
- **Contexto:** desde o Go 1.22 o `ServeMux` aceita método e parâmetros na rota (`GET /api/maps/{id}`).
- **Decisão:** sem framework (Gin, Echo, Chi).
- **Trade-off:** escrevemos à mão alguns helpers (JSON, middlewares). Em troca: zero dependências e entende-se tudo que acontece.

## 003 — Escutar em todas as interfaces (`:8080`)
- **Contexto:** os primos acessam pelo Wi-Fi de casa.
- **Decisão:** padrão `:8080`; o servidor imprime os IPs da rede ao subir.
- **Trade-off:** qualquer aparelho na rede alcança o servidor → por isso vai ter login. Não expor para a internet.

## 004 — Binário único (planejado para a parte do front)
- **Decisão:** o React compilado será embutido no executável com `go:embed`.
- **Por quê:** para jogar, basta rodar um `.exe` — sem Node, sem dois processos.

## Pendente — Persistência: JSON vs SQLite
