# Estado atual

_Atualizado em: 2026-12-01_

## Feito
- **Parte 1 — Esqueleto** (reorganizado na Parte 2).
- **Parte 2 — Infra + banco:** compose `db` + `api`, pgx + sqlc + goose, `cmd/` + `internal/`
  (ADRs 0006, 0008, 0009). Testado no PC do Nathan.
- **Parte 3 — Usuários e login** (ADR 0010): admin/mestre/jogador, bcrypt, sessão em cookie
  com hash no banco, cadastro aberto, troca de mestre em transação. Migração 00002.
- **Parte 4 — Compêndio** (ADRs 0011, 0012):
  - Migração `00003_compendium.sql`: `compendium_entries` (JSONB), `compendium_sources`,
    extensões `pg_trgm` + `unaccent`, função `search_norm()`, índices GIN de trigramas.
  - SRD 5.1 (5e-database, `en` + `pt-BR`) embutido em `server/internal/compendium/srd/`,
    importado ao subir quando o hash muda (2.317 entradas, ~0,4 s).
  - Rotas (logado): `GET /api/compendium?kind=&q=&limit=&offset=` → `{total, items}`;
    `GET /api/compendium/kinds`; `GET /api/compendium/{kind}/{slug}`;
    `GET /api/compendium/credits` (público).
  - **Testado** na nuvem: import, reimport pulado, busca com/sem acento e em pt, 404, 401,
    escape de `%`, paginação, uso do índice (EXPLAIN).

- **Parte 5 — Fichas (backend)** (ADR 0013):
  - Migração `00004_characters.sql`; motor de regras `internal/rules` com cache em memória;
    uploads `internal/uploads` (volume `uploads` no compose; Dockerfile com `--chown`).
  - Rotas `/api/characters` (lista, criar, preview, ler, salvar, apagar, foto).
  - **Testes:** 6 testes unitários do motor (`go test ./internal/rules/`) + 15 cenários
    de ponta a ponta com curl (permissões, público/privado, foto, tipos, limite, path traversal).
  - **Não testado:** volume de uploads no Docker real (sem daemon na nuvem).

- **Parte 6 — Front (esqueleto completo) + nginx** (ADR 0014, telas em `docs/telas.md`):
  todas as rotas existem; funcionais: entrada/setup, fichas (lista, ficha completa/pública,
  formulário com preview ao vivo, foto), compêndio (busca + layouts por tipo), admin, conta,
  créditos. Placeholders: mestre, controle de mapa, mesa, mundo. Serviço `web` no compose.

- **Parte 7 — Criador de ficha guiado** (ADR 0015): `GET /api/builder/options` normaliza as
  escolhas do SRD; migração `00005` (`choices`); motor aplica bônus racial à escolha,
  ferramentas e idiomas; assistente de 8 passos com rascunho local. Corrigido bug de traços
  que sumiam (decodificação). Testes: 10 no motor (inclui decodificar todo o SRD) + roteiro no
  navegador criando um Anão Guerreiro do zero.

- **Parte 8a — Conteúdo da mesa** (ADR 0016): CRUD de entradas `source='mesa'` no formato do
  SRD (motor/criador/compêndio funcionam sem código novo), regra da casa por slug igual ao SRD,
  cache do motor sincronizado, formulários por esquema. Testado via API e navegador.

- **Parte 8b — Open5e** (ADR 0017): conversor offline `cmd/open5e-convert` → 10 livros em
  `internal/compendium/open5e/` (1.544 monstros, 833 magias, 1.063 itens), uma fonte por livro,
  migração `00006` (títulos), filtro por livro no front, licenças OGL/CC-BY nos créditos.
  Compêndio total: 1.879 monstros, 1.152 magias, 1.425 itens mágicos.

- **Parte 9 — Mapas** (ADR 0018): tabela `maps` + `table_state` (migração `00007`), upload até
  25 MB com dimensões lidas no servidor, grid calibrável (slider + alinhar pelo clique),
  câmera da mesa por mapa, react-konva (`MapStage`), `/mestre/mapas`, `/mestre/mapas/:id`,
  `/mesa` mostrando o mapa ativo. Testado no navegador com 2 janelas.

- **Parte 10 — Mesa em tempo real** (ADR 0019): `internal/realtime` (hub, fila por cliente,
  debounce), `GET /api/ws` (cookie + Origin), protocolo `hello/table/view/presence`, REST publica
  depois do commit, câmera ao vivo do mestre ("📡 mesa segue minha visão") com gravação em 1 s,
  presença no controle, reconexão automática no front (`web/src/api/socket.ts`). Polling removido.

- **Parte 11 — Tokens e régua** (ADR 0020): tabela `map_tokens` (migração `00008`), posição em
  quadrados, personagens (foto da ficha), monstros do compêndio (tamanho → quadrados, numeração),
  marcadores, ocultos só para o mestre, arraste com régua ao vivo na mesa (5e/alternada),
  `TokenLayer` + `TokenPanel`. Testado via API, sonda WS e navegador com 2 janelas.

- **Parte 12 — Névoa de guerra** (ADR 0021): `internal/fog` (faixas por linha), migração `00009`
  (`fog_enabled`, `fog`), `POST /api/maps/{id}/fog` com `FOR UPDATE`, tokens na névoa e arrastes
  para a névoa filtrados no servidor, `FogLayer` (evenodd, borda suave na mesa), `FogPanel`
  (retângulo revelar/cobrir, tudo, prévia da mesa), `MapStage.tool`.

- **Parte 13 — PWA + QR** (ADR 0022): manifest + ícones, `public/sw.js` (só em https/localhost),
  instalar (`lib/pwa.ts`), QR (`qrcode`) com endereço `PUBLIC_URL` → origem da página → `lanIps`
  do health; mesa (espera + tecla Q), `/convidar`, `InstallCard` na página inicial.

- **Parte 14 — Mundo** (ADR 0023): migração `00010` (`world_entries`), hierarquia com
  `WITH RECURSIVE` e bloqueio de ciclo, `[[links]]` + "mencionado em" (GIN), segredos com 404,
  bloco "só o mestre" (notas, mapa, ficha de combate), Markdown (`react-markdown`), modelos.
  **Roadmap de funcionalidades concluído.**

- **Pacote Nysara** (ADR 0024): fonte embutida `nysara` com 18 sub-raças, 21 traços e 36
  subclasses originais (3 por classe); motor aplica proficiências e magias de subclasse;
  compêndio lista opções de todas as fontes. Editar: JSON em `server/internal/compendium/nysara/`
  + `go test ./internal/rules/`. Catálogo: `docs/pacote-nysara.md`.

- **Design D1 — Fundação** (ADR 0025, CSS puro + tokens): `web/src/styles/` (tokens, base,
  components, layout, screens) importados por `index.css`; Space Grotesk + JetBrains Mono (Google
  Fonts no `index.html`); tema só escuro; ficha técnica (`.abilities/.stats/.spec`: grade de 1px);
  botões (`.primary`, `.ghost`, `.danger`, `.link`, `.active`, submit = primário); novo `AppLayout`
  (lucide; no celular a navegação principal vira barra fixa embaixo); tela de entrada em 2 colunas;
  `Loading/ErrorBox/Placeholder/Warnings` com ícones. Build + oxlint OK; login conferido no navegador
  (desktop e celular). **Telas logadas ainda não conferidas no navegador.**

## Agora
- Conferir as telas logadas com o visual da D1 (precisa de login no navegador do Claude).
- Depois: **D2+** — tela por tela (sugestão: ficha → compêndio → mestre/mapa → mundo → início/admin).

## Próximas partes (roadmap)
- **Etapa de design** (ADR 0025): D1 fundação ✅ · D2+ telas, uma por vez.

## Ideias para depois
- Traduzir nomes de magias/itens/monstros para pt (busca por "Bola de Fogo").
- Jogador mover o próprio token pelo celular.
- `avahi` no notebook para `http://rpg.local`.
- Câmera ao vivo: mandar o zoom relativo à largura da tela (hoje monitor maior mostra mais área).
- Tokens: PV/condições no token, régua livre (medir sem mover), ordem de iniciativa.
- Névoa: visão automática pelos tokens; pincel; desfazer.
- HTTPS na LAN (Caddy/mkcert ou domínio com DNS-01) para PWA completo no Android.
- Code splitting do front (bundle > 500 kB: Konva + compêndio + markdown).
- Mundo: aviso ao vivo quando algo é revelado; seções secretas dentro do texto; linha do tempo.
- Pacote Nysara: raças próprias de Nysara; talentos; nomes de magias em português.
- Testes de integração da API (Go `httptest` + Postgres) — hoje manuais com curl;
  o motor de regras já tem testes unitários.
- Motor: modelar traços que hoje são só texto (Robustez Anã, Defesa sem Armadura) e itens mágicos.
- Open5e: Tome of Heroes (raças/classes/antecedentes) exige mapear regras.
- Assistente: passo de multiclasse; ouro inicial alternativo; magias conhecidas/preparadas na criação.
- Limite de tentativas de login (não prioritário).

## Ambiente de execução
- **Alvo:** notebook Linux do Nathan (Docker nativo). **Dev:** PC Windows (Docker Desktop).

## Armadilhas conhecidas
- **Ambiente cloud do Claude:** `proxy.golang.org`, `golang.org/x`, `gopkg.in`, `go.uber.org`,
  `modernc.org` bloqueados. Espelhos do GitHub em `/home/claude/gomirror` + `replace` locais
  **só na cópia da nuvem** (`/tmp/go.mod.sandbox`); o `go.mod` entregue vai sem `replace`.
  `sqlc` pelo release do GitHub (`/tmp/sqlc`). Postgres 16 local (`pg_ctl start` em `/tmp/pg/data`,
  porta 55432; cai entre turnos). Docker CLI existe, daemon não.
  GitHub (git clone) funciona: 5e-database clonado em `/tmp/5e-database`.
- **device_bash no PC do Nathan falha** — usar device_commit_files (máx. 50 arquivos por chamada).
  Não dá para apagar arquivos.
- Docker Desktop no PC: depois de reiniciar, os containers antigos podem ficar sem rede
  (`lookup db ... network is unreachable`) → `docker compose up -d --force-recreate db api`.
- Dev do front: `.claude/launch.json` sobe o Vite na 5173 (proxy para a API em 127.0.0.1:8080).
- PC do Nathan tem outros projetos com containers; portas aqui: 5432 e 8080.
