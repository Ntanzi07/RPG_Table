# 0005 — Persistência: PostgreSQL

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
Dados: usuários, sessões, fichas, mapas (com tokens, névoa e câmera).
Poucos usuários (5–10), muitas escritas pequenas durante o jogo
(ex.: pintar névoa gera rajadas de alterações).

## Opções consideradas
- **JSON em memória + arquivo:** zero dependências, mas não é banco de verdade.
- **SQLite:** banco real num arquivo, sem serviço extra.
- **PostgreSQL (container):** o que se usa em vagas de backend; o Nathan já gosta de usar.
  Com Docker Compose (ADR 0006) custa só mais um serviço.

## Decisão
PostgreSQL como serviço `db` no Docker Compose, dados num volume nomeado.

## Consequências
- Precisa de schema e **migrações** versionadas.
- Para 10 usuários é mais do que o necessário — escolhido também pelo aprendizado.
- O acesso passa por uma camada de repositório, para os handlers não conhecerem SQL.
- Rajadas (névoa, mover token) não devem gerar uma query por evento sem necessidade:
  estado ao vivo do mapa pode ficar em memória no servidor e ser gravado agrupado.
