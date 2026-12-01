# 0006 — Serviços separados com Docker Compose

- **Status:** Aceita
- **Data:** 2026-11-29
- **Substitui:** 0004

## Contexto
O servidor vai rodar num **notebook Linux** que o Nathan leva para a casa dos primos.
Ele quer front, back e banco como serviços separados (aprendizado de backend/infra).

## Decisão
`docker-compose.yml` com três serviços:

| Serviço | Imagem | Papel |
|---|---|---|
| `web` | nginx | serve o React compilado e faz proxy de `/api/*` e `/api/ws` para `api` |
| `api` | Go (build multi-stage) | REST + WebSocket |
| `db`  | postgres | dados; volume nomeado |

Só o `web` publica porta no host (80). `api` e `db` ficam na rede interna do compose.

## Por que o nginx na frente de tudo
Para o navegador, front e back ficam na **mesma origem** → sem CORS, cookie de
sessão funciona sem truques, WebSocket no mesmo endereço. O proxy de `/api/ws`
precisa repassar os headers `Upgrade` e `Connection`.

## Desenvolvimento
No dia a dia: Vite (hot reload) com proxy para o Go rodando local + só o `db` no Docker.
O compose completo é o "modo jogo".

## Consequências
- Dentro do container o Go não sabe o IP do notebook → o endereço público
  (usado no QR code) vem da variável `PUBLIC_URL`.
- Uploads (fotos, mapas) ficam num volume montado no `api`.
- Sugestão para o notebook: `avahi` (mDNS) para acessar por `http://rpg.local`.
