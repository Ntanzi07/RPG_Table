# 0004 — Binário único com o front embutido

- **Status:** Substituída por 0006
- **Data:** 2026-11-29

## Contexto
No dia do jogo, o Nathan quer só ligar e jogar.

## Decisão (original)
Embutir o React compilado no executável Go com `go:embed`.

## Por que foi substituída
O Nathan quer separação de serviços (web / api / banco) com Docker Compose,
rodando num notebook Linux — onde Docker não tem o atrito do Windows. Ver 0006.
