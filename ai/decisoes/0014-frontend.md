# 0014 — Frontend: React + Vite + TypeScript, React Router, TanStack Query

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
O Nathan pediu "um esqueleto bem completo" das telas; **decisões de design (visual)
ficam para depois**. Stack (React + Vite + TS) já estava em `ai/contexto.md`.

## Decisões (técnicas; tomadas pela IA e explicadas na entrega)
- **Gerado com `npm create vite` (template react-ts)** em vez de configurado de memória:
  as versões atuais (Vite 8, React 19, TypeScript 7, React Router 8, oxlint) são mais
  novas que o conhecimento da IA.
- **React Router 8** (`createBrowserRouter` + `RouterProvider` de `react-router/dom`).
  Todas as rotas em `web/src/router.tsx`; guardas em `web/src/auth/guards.tsx`
  (só conforto de navegação — quem protege é o backend).
- **TanStack Query** para estado do servidor: cache por chave, invalidação após mutações,
  `keepPreviousData` em buscas, sem retry em 4xx. Sem Redux/Zustand: não há estado
  global de cliente que justifique.
- **Cliente HTTP único** (`web/src/api/client.ts`): cookie same-origin, erro `{"error"}` →
  `ApiError`. Tipos espelhando o backend em `web/src/api/types.ts`.
- **Filtros do compêndio na URL** (`?kind=&q=&p=`): voltar/recarregar/compartilhar funcionam.
- **Preview ao vivo** da ficha: rascunho com debounce de 300 ms → `POST /api/characters/preview`.
- **CSS puro e neutro** (`web/src/index.css`), marcado como provisório. Sem biblioteca de UI
  ainda — escolha fica para a etapa de design.
- **Produção:** `web/Dockerfile` (node:24-alpine build → nginx:1.29-alpine);
  `web/nginx.conf` com SPA fallback, proxy de `/api` (com headers de WebSocket, timeout 1h)
  e `/uploads`, cache imutável de `/assets`, `client_max_body_size 25m`.
- **Compose:** `web` publica `${WEB_PORT:-80}`; `api` agora só em `127.0.0.1:8080` (para o Vite no
  dev). Os usuários acessam só pelo nginx.

## Ajustes no backend feitos nesta parte
- `meta` de sub-raças/subclasses ganhou `raceSlug`/`classSlug` (filtrar selects).
- `importerVersion` entra no hash do compêndio (mudar o extrator força reimportação).
- `/api/health` devolve `publicUrl`.
- Busca do compêndio ordena por relevância (exato > começa com > contém) — bug achado
  no teste no navegador: "chain mail" trazia "Barding: Chain Mail" (armadura de cavalo) primeiro.
- Item do inventário guarda `name` de exibição.

## Testes
TypeScript (`tsc -b`), oxlint e build sem erros. Roteiro no navegador (Playwright + Chrome):
login/redirect, criar ficha completa com preview, salvar, espiar item, compêndio, admin,
mesa, 404, visão de outro jogador, celular. nginx validado (`nginx -t`) e testado com a API.
