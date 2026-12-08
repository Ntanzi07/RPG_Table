# RPG Table

Gerenciador de mesa de D&D para jogar com os amigos na rede de casa:
fichas com foto e história, e um mapa da mesa (grid, tokens, névoa de guerra,
distância de movimento) exibido num monitor.

## Rodar — modo jogo (Docker)

```bash
cp .env.example .env          # uma vez; troque a senha
docker compose up -d --build
```

Abra `http://localhost` (ou `http://IP-da-máquina` no celular, mesmo Wi-Fi).
Porta 80 ocupada? Defina `WEB_PORT=8000` no `.env`.

> Funciona no PC e não no celular? Firewall. No Windows, libere em **Redes privadas**.

**Celulares (QR code + app):** coloque `PUBLIC_URL=http://IP-do-notebook` no `.env` (no Docker o
servidor não descobre o IP sozinho). A tela da mesa mostra o QR quando não há mapa; com mapa,
aperte **Q** no teclado. Também em **📱 Convidar** (`/convidar`). No celular: iPhone →
Compartilhar → *Adicionar à Tela de Início* (abre em tela cheia); Android → ⋮ → *Adicionar à
tela inicial* (em http vira atalho; a instalação completa de PWA exige https — ADR 0022).

## Rodar — desenvolvimento

```powershell
docker compose up -d db                     # só o banco
cd server
$env:DATABASE_URL="postgres://rpg:troque-esta-senha@localhost:5432/rpg?sslmode=disable"
go run ./cmd/api
```

Front com hot reload (em outro terminal):

```powershell
cd web
npm install      # uma vez
npm run dev      # http://localhost:5173 — repassa /api para o Go na 8080
```

Mudou alguma query ou migração? Rode `sqlc generate` dentro de `server/`.

Atualizar o conteúdo do Open5e (raro):

```bash
git clone --depth 1 https://github.com/open5e/open5e-api.git /tmp/open5e
cd server && go run ./cmd/open5e-convert -src /tmp/open5e/data/v2 -out internal/compendium/open5e
```

Testes (dentro de `server/`): `go test ./...` — motor de regras e hub do WebSocket (`go test -race ./internal/realtime/` confere corridas).

## Estrutura

```
server/   backend Go
web/      frontend React (Vite + TypeScript) + nginx
docs/     documentação para humanos
ai/       contexto, estado e decisões (ADRs) — passagem de bastão entre IAs
CLAUDE.md / AGENTS.md   apontam as IAs para ai/README.md
```

## Roadmap

1. [x] Esqueleto e acesso pela rede
2. [x] Infra: Docker Compose + Postgres + migrações
3. [x] Usuários e login (admin, mestre, jogador)
4. [x] Compêndio: SRD 5.1 (magias, monstros, itens, classes...) com busca
5. [x] Fichas (backend) + motor de regras + upload de foto
6. [x] Front: esqueleto de todas as telas + nginx (ver `docs/telas.md`)
7. [x] Criador de ficha guiado (auto-preenchimento)
8. [x] Conteúdo da mesa (homebrew) + Open5e (1.500+ monstros, 800+ magias, 1.000+ itens)
9. [x] Mapas: upload, grid calibrável, zoom, mapa ativo na mesa
10. [x] Tela da mesa em tempo real (WebSocket)
11. [x] Tokens e movimento com distância
12. [x] Névoa de guerra
13. [x] PWA + QR code na tela da mesa
14. [x] Mundo (lore, locais, NPCs)

**Etapa de design** (`ai/DESIGN.md`, ADR 0025)

- [x] D1 — Fundação: tokens, fontes, componentes base, menu
- [ ] D2+ — Tela por tela

## Conteúdo da mesa

Além do SRD e do Open5e, o app traz dois pacotes próprios: o **Common Pack**, com 12 antecedentes, 5 sub-raças e
36 subclasses (`docs/common-pack.md`), e o **Pacote Original**, com 28 subclasses, 41 talentos e 48 monstros
(`docs/pacote-original.md`). Os dados ficam em `server/internal/compendium/common/` e `original/`.

## Créditos

Inclui material do System Reference Document 5.1 ("SRD 5.1") da Wizards of the Coast LLC,
licenciado sob CC-BY-4.0. Dados estruturados do projeto 5e-database (MIT).
Inclui conteúdo aberto (OGL 1.0a / CC-BY 4.0) de Kobold Press e outros, via Open5e.
Detalhes em `server/internal/compendium/srd/NOTICE.md` e `server/internal/compendium/open5e/NOTICE.md`.

## Arquitetura

```
navegador ──► web (nginx :80) ──► /          React
                               └─► /api, /api/ws ──► api (Go) ──► db (Postgres)
```
