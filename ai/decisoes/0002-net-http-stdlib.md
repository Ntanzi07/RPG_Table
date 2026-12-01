# 0002 — HTTP com `net/http` da biblioteca padrão

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
Desde o Go 1.22, o `http.ServeMux` aceita método e parâmetros na rota
(`GET /api/maps/{id}`, lido com `r.PathValue("id")`).

## Opções consideradas
- **stdlib:** zero dependências; método errado já devolve 405 sozinho.
- **Gin / Echo / Chi:** mais açúcar sintático, mas dependência extra e "mágica".

## Decisão
`net/http` puro. Helpers próprios para JSON (`writeJSON`) e middlewares de auth.

## Consequências
Algum código manual a mais; em troca, o Nathan entende tudo que acontece.
