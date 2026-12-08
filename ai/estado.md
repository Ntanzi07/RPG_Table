# Estado atual

_Atualizado em: 2026-12-08_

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

- **Common Pack** (antes Pacote Nysara; ADR 0024 e 0041): fonte embutida `common` com 18 sub-raças, 21 traços e 36
  subclasses originais (3 por classe); motor aplica proficiências e magias de subclasse;
  compêndio lista opções de todas as fontes. Editar: JSON em `server/internal/compendium/common/`
  + `go test ./internal/rules/`. Catálogo: `docs/common-pack.md`.

- **Design D1 — Fundação** (ADR 0025, CSS puro + tokens): `web/src/styles/` (tokens, base,
  components, layout, screens) importados por `index.css`; Space Grotesk + JetBrains Mono (Google
  Fonts no `index.html`); tema só escuro; ficha técnica (`.abilities/.stats/.spec`: grade de 1px);
  botões (`.primary`, `.ghost`, `.danger`, `.link`, `.active`, submit = primário); novo `AppLayout`
  (lucide; no celular a navegação principal vira barra fixa embaixo); tela de entrada em 2 colunas;
  `Loading/ErrorBox/Placeholder/Warnings` com ícones. Build + oxlint OK; login conferido no navegador
  (desktop e celular). **Telas logadas ainda não conferidas no navegador.**

- **Design D2a — Criador (classe/atributos)** (ADR 0015, atualização): tabela de progressão 1–20
  (`GET /api/builder/progression`, `ProgressionTable.tsx`), subclasse só no nível certo, bônus de raça
  embaixo do valor nos atributos. go test + build + oxlint OK. **Não conferido no navegador** (sem login).

- **Design D2b — Conteúdo em inglês** (ADR 0026): Nysara traduzido (75 entradas, slugs novos),
  migração `00011` (fichas/regras da casa com slug antigo), front mostra `name`/`data` em inglês.
  go test + build + oxlint OK; migração testada em transação com ROLLBACK.

- **Design D3a — Compêndio: níveis na classe**: `levels` (fighter-1…20) saíram da busca sem tipo e
  da contagem (`compendium.sql`; só com `kind=levels`); página da classe com ficha técnica (dado de vida,
  salvaguardas, conjuração, nível da subclasse), proficiências e a tabela 1–20 com chips de subclasse
  (`?sub=` na URL). `ProgressionTable` virou componente compartilhado (`components/`, `level` opcional).
  Login agora volta com a query string (`?next=` com `search`). Migração 00011 reescrita sem tabela
  temporária (o sqlc a virava modelo Go). go test + build + oxlint OK.

- **Design D3b — Compêndio: lista nova**: busca com ícone e limpar, chips de tipo com ícone Gi e
  contagem, "Outros tipos" e "Livro" como campos rotulados, linhas com ícone do tipo (`KindIcon.tsx`),
  nome, resumo em mono e badges (tipo/livro/mesa), estado vazio, paginação com lucide; no celular a
  linha empilha e os chips rolam de lado. Busca ordena por `name` (inglês). Créditos ganharam a
  atribuição do Game Icons (CC BY 3.0) e Lucide. Conferido com marcação injetada (1280 e 375).

- **Design D3c — Compêndio: filtros por tipo**: magias (círculo, escola, classe, concentração, ritual),
  monstros (tipo, tamanho, ND mín./máx.), itens mágicos (raridade). Backend: `compendium/filters.go`
  (lista branca por tipo → `meta @> filtro` + faixa de ND), `GET /api/compendium/facets?kind=` (opções
  com contagem, ordem do livro). Front: `KindFilters.tsx` + `lib/compendiumFilters.ts`, filtros na URL,
  trocar o tipo limpa os filtros. Testes: unitários (`filters_test.go`) e **primeiro teste de integração
  com banco** (`search_db_test.go`, só leitura, roda com `TEST_DATABASE_URL`, senão é pulado).

- **Design D3d — Compêndio: páginas das entradas**: magia (linha de rótulo, ficha técnica com tempo/
  alcance+área/duração/componentes/salvaguarda ou ataque, material, texto em coluna legível, dano por
  círculo ou por nível do personagem — `damage` é LISTA no banco —, classes); monstro (ficha técnica
  CA/PV/deslocamento/ND/proficiência, atributos, linhas rotuladas salvaguardas/perícias/resistências/
  sentidos/idiomas, seções de ações + texto das lendárias). `KV` virou linha rótulo mono + valor.
  Bug da D1 corrigido: no celular o `backdrop-filter` do topo prendia a barra de baixo no topo.
  **Conferido com dados reais** (fetch interceptado só na aba de teste: Fireball, Adult Red Dragon,
  Runeswarm/Tome of Beasts 2), 1280 e 375.

- **Design D4a — Classes + retrato**: meta das classes ganhou `saves`/`armor`/`spellcasting`
  (`importerVersion` 4 → reimporta); criador com cartões de classe (`ClassIcon.tsx`, papel e atributo
  principal em `lib/classInfo.ts`, dado de vida, salvaguardas, armadura, magia) e painel "No 1º nível"
  com descrições; `PortraitPicker.tsx` (moldura 4:5, valida tipo e 5 MB); retrato escolhido no passo
  Detalhes fica na memória e sobe logo após criar a ficha (falha → aviso, ficha continua criada);
  ficha com cabeçalho (retrato grande + ficha técnica raça/classe/nível/jogador). Conferido com dados
  reais simulados no painel (1280/375). **Não testado de ponta a ponta:** criar + enviar retrato.

- **Design D4b — Visual da ficha**: motor calcula `carry` (peso por linha do inventário × qtd, total,
  capacidade = FOR × 15; teste `TestCarryWeight`); cabeçalho com retrato + identidade + atributos +
  números (ficha pública: história/aparência no lugar); abas reescritas em `ComputedView.tsx`:
  ataques em tabela (aviso de sem proficiência com ícone) + magia (`SpellSlots`, sempre preparadas),
  salvaguardas/perícias com marca quadrada e modificador alinhado, inventário com peso/equipado/barra
  de carga/moedas PC-PP-PE-PO-PL, recursos agrupados por origem + proficiências/idiomas em etiquetas.
  `EntryPeek` com chevron (sem ▸). Conferido com ficha gerada pelo motor (1280/375).
  Limitação: pacotes do SRD (Explorer's Pack) não têm peso no compêndio.

- **Design D4c — Painel de sessão** (ADR 0027): migração `00012` (`session` jsonb), `rules/session.go`
  + 5 testes, `PATCH /api/characters/{id}/session` (FOR UPDATE), `SessionPanel.tsx` na ficha: PV com
  dano/cura/temp. e barra (vermelha ≤ 1/4 com texto), testes contra a morte quando cai, inspiração,
  exaustão, espaços de magia e dados de vida em quadradinhos clicáveis, 14 condições, descansos.
  Queries testadas em BEGIN/ROLLBACK; tela conferida com rota simulada (1280/375). **Não testado
  de ponta a ponta com login real.**

- **Design D4d — Magias**: motor carrega `spells`; `rules/spells.go` dá modo por classe (known/prepared/
  spellbook), truques, conhecidas/grimório (6+2/nível), preparadas (mod+nível; paladino mod+½), círculo
  máx. e `computed.spells` resolvidas + avisos (fora da lista, círculo alto, acima do limite); testes
  `TestSpellLimits` (7 classes) e `TestChosenSpells`. Front: `SpellPicker.tsx` (abas por círculo, busca,
  SRD/outros livros, limites ao vivo), passo **Magias** no criador (passo 7 de 9) e aba **Magias** na
  ficha (leitura por círculo + "Editar magias" → PUT). Conferido com dados reais simulados.
  **Plano D4 concluído.**

- **Campanhas — Parte 1 do plano E** (ADR 0028): migração `00013`, `campaigns.go`, mundo/mapas filtrados
  pela campanha ativa via `active_campaign()`, `/mestre/campanhas`, etiqueta no topo, filtro em Fichas,
  seletor de campanha na ficha. Testado no banco (BEGIN/ROLLBACK) e na tela (API simulada).
- **QR code**: `.env` `PUBLIC_URL=http://192.168.15.71` (rpg.local não resolve na rede de casa); container
  `web` reconstruído (porta 80 com o front novo). Se o IP do PC mudar, atualizar o `.env`.

- **Tela de jogo — Parte 2 do plano E**: `GET /api/game` (mestre; heróis da campanha ativa como ficha
  completa), aviso WebSocket `hero` {characterId} depois de PATCH de sessão e PUT da ficha (`publishHero`),
  telas `jogo` e `ficha` no WS. Front: `/mestre/jogo` (`GamePage.tsx`): cartão por herói com retrato, CA,
  PV/temp./barra, dano/cura/temp., condições, inspiração, exaustão, caído com testes; descanso curto/longo
  do grupo. A ficha escuta o WS e atualiza quando o mestre mexe. Testado com API simulada (WS real exige
  login).

- **Descanso curto — Parte 3 do plano E**: `SessionOp.spendHitDice {count, roll}` (soma dos dados físicos;
  servidor soma CON × qtd, cura, valida restantes e faixa da soma; teste `TestSpendHitDice`); ficha:
  "Descanso curto" abre formulário (dados a gastar, soma, cura prevista); tela de jogo: descanso curto do
  grupo só devolve espaços de bruxo (dados de vida na ficha de cada um). Limitação: recursos de classe
  que voltam no descanso (Second Wind, Action Surge…) ainda não são contados.

- **Ficha com retrato — Parte 4 do plano E**: banner com o retrato inteiro (cover, recorte puxado para o
  rosto), degradê de baixo para cima e identidade por cima (raça/nível, nome h1, classe, jogador, campanha);
  Trocar retrato/Editar/Apagar sobre a imagem; sem foto, o ícone da classe grande e apagado. Lista de
  fichas/início em cartões 4:5 no mesmo estilo (`CharacterCard.tsx`). Validação de imagem em `lib/image.ts`.
  Corrigido bug da parte 1: no celular a barra de cima (com a etiqueta da campanha) passava de 375 px e a
  página inteira encolhia — marca vira só o d20 e a etiqueta encolhe (≤ 520 px).

- **Antecedentes — Parte 5 do plano E** (ADR 0024, atualização): 12 antecedentes originais no Pacote
  Nysara (`backgrounds.json`), escolha de ferramenta do antecedente no motor/criador, perícias no cartão,
  teste `TestPackBackgrounds`. Catálogo em `docs/common-pack.md`.

- **Prisão Eterna — Parte 6 do plano E** (ADR 0018, atualização): `maps.kind` battle|scene (migração
  `00014`), envio escolhe o tipo, mesa mostra a imagem do lugar inteira. Lore no Mundo da campanha Nysara
  Hell, tudo **secreto**: A Prisão Eterna (+5 salas dentro), Malvorn o Carcereiro (nome sugerido), Nysara o
  Dragão Acorrentado, Correntes de Sangue, A Queda de Nysara — com notas "só o mestre" e ganchos.
  Registro inicial em `docs/lore/prisao-eterna.json` (inserido via SQL com links validados; depois disso,
  editar pelo app). **Plano E concluído.**

- **Ficha sem banner** (pedido do Nathan): cabeçalho com retrato pequeno (112 px, 4:5) + nome/classe/jogador/
  campanha; botões à direita. Cartões da lista continuam com retrato.
- **Antecedentes clássicos** (ADR 0024, atualização 2): 12 com nomes simples; migração `00015`.

- **Sub-raças inspiradas** (ADR 0024, atualização 3): Stoneborn Dwarf, Sylvan Elf, Shadow Elf, Sturdyfoot
  Halfling, Woodland Gnome; linhagens temáticas removidas; `speed` por sub-raça no motor; migração `00016`.

- **Lore da campanha reescrita** (história do Nathan): 13 entradas secretas no Mundo de "Nysara Hell" —
  A Prisão Eterna (Sala do Ritual, Corredores dos Ossos, Câmara de Nysara), Crafta (Ilha do Despertar),
  Varlosh o Necromante, Nysara (dragoa, maligna), Marca de Nysara, Espada Antiga de Nysara (2 partes), Os
  Sacrifícios de Varlosh, O Despertar (roteiro da sessão 1), A Libertação de Nysara (reviravolta). Texto da
  entrada = o que os personagens podem descobrir (as meias verdades dela); notas do mestre = a verdade.
  Registro em `docs/lore/campanha-nysara.json` (o rascunho Malvorn foi apagado). **Plano F concluído.**

- **Tela de campanhas** (ADR 0029): menu do topo = Início · Fichas · Compêndio · **Campanhas** (Mundo saiu).
  Campanha aberta tem menu à esquerda (Lugares, Facções, Personagens, Eventos, Lore), voltar em cada tela,
  banners com a imagem de cada entrada, lugares com os de dentro logo abaixo, e a **lore como linha do
  tempo**: capítulos em ordem, eventos dentro, chips de quem/onde (os [[links]]). API do mundo aceita
  `?campaign=`; migração `00017` (`position`, `period`); `POST /api/world/{slug}/move`. A lore ganhou
  "Ato I — A Prisão Eterna" e "Ato II — A Busca pela Espada". Topo ajustado para tablet (768–1024) e
  telas médias (rótulos de Admin/Mesa só no ícone até 1360px). Container `api` reconstruído; `web` (porta
  80) ainda não.

- **Criador de ficha revisto** (ADR 0015, atualização de 2026-12-02): sem o modo livre (rota redireciona);
  linha do tempo dos 9 passos no topo; Voltar/Próximo numa barra fixa embaixo, "Criar personagem" no
  último passo; raça e sub-raça mostram cada traço em cartão; classe mostra o que dá (PV, armaduras,
  armas, ferramentas, perícias) e o **resumo do nível escolhido** (no lugar de "No 1º nível"); equipamento
  em cartões de item (ícone, dano/CA, seu ataque) com janela de detalhes; magias em cartões com ícone da
  escola e janela de detalhes. Componentes novos: `InfoDialog`, `ItemInfo`, `SpellInfo`. Testado no painel
  com dados reais (servidor Go temporário só leitura, apagado depois). Container `web` reconstruído.
  Depois: escolher a classe leva à **subtela Nível e subclasse** (bolinha menor e tracejada na linha do
  tempo, não conta no "Passo X de 9"); Revisão no celular consertada (grade de 1 coluna crescia com a
  tabela de ataques; agora `minmax(0, 1fr)`, e os números vêm em cima no lugar do painel lateral).
  Terceira rodada (2026-12-03, celular): números do personagem num **botão flutuante** (canto de cima,
  abre janela; Recomeçar mora nela no celular); **Magias ⇢ Truques** em duas telas, que **somem** se a
  classe não tem o que escolher no nível (roteiro em `wizard/flow.ts`, rascunho guarda o nome do passo);
  classes em **2 colunas compactas** no celular, a escolhida abre com "Continuar". A segunda e a terceira
  parte ainda não estão no container `web`.

- **Arraste com deslocamento** (ADR 0018, atualização de 2026-12-03): no controle do mapa, arrastar um
  token mostra a **área alcançável** (azul, a partir de onde ele estava) e a régua "25/30 pés"; soltar
  além do limite → o token **gruda** no último quadrado alcançável na direção do arraste (ímã). **Alt**
  solta o limite (régua vermelha "⚠ além do deslocamento", área tracejada); a caixa "🧲 parar no
  deslocamento" do painel de tokens faz o mesmo no toque. Deslocamento: `tokenOut.speed` (pés), só nas
  respostas do mestre (`withSpeeds` em `GET /api/maps/{id}` e nas respostas de token) — herói =
  `Computed.Speed` do motor; monstro = `speed.walk` do compêndio (sem andar → o maior); marcador/sem
  dado → livre. Escala = `feet_per_cell` + `diagonal` que o mapa já tinha (sem migração). Query
  `ListTokens` ganhou LEFT JOIN no compêndio (`sqlc generate`). Testado no navegador (servidor Go
  temporário só leitura, apagado depois): elfo 30 ft parou a 6 quadrados, Alt liberou, ogro (Grande,
  40 ft) por toque parou a 8. Container `web`/`api` **não** reconstruídos.

- **Painel da sessão** (ADR 0030, 2026-12-03): `/mestre` virou o dashboard do mestre — heróis com PV,
  condições, descanso (um ou o grupo), **subir de nível** (rota nova `POST /api/characters/{id}/level-up`,
  `rules.LevelUp` com teste), conectado/fora; **na mesa agora** + cenários/mapas de batalha com um clique;
  **conectados**; atalhos. Ficha do jogador ganhou o aviso de nível novo (o que escolher + "Entendi").
  Testado no painel contra uma **cópia descartável do banco** (`rpg_uitest`, apagada no fim). Container
  `api` e `web` ainda sem isso.
- **Subir de nível guiado + cenários do Mundo** (ADR 0030, atualização): `/fichas/:id/subir-nivel` mostra
  o que o herói ganhou e só as escolhas do nível (subclasse, atributo, magias); o **formulário avançado foi
  apagado** (`/fichas/:id/editar` → ficha). Cenário de roleplay = **lugar do Mundo com imagem**
  (migração 00018, `GET /api/table/scenes`); `/mesa` mostra só a ilustração. Testado em cópia descartável.
  Containers não reconstruídos.
- **Edição direto na ficha** (ADR 0031): inventário (−/+, equipar, tirar, buscar e adicionar) e moedas
  salvam no clique; História com Editar (nome, alinhamento, textos); Notas com Salvar/Desfazer. Rota nova
  `PATCH /api/characters/{id}` (só o "caderno", nunca PV/nível/sessão); o `PUT` passou a manter o PV do
  banco. Testado em cópia descartável (dano do mestre no meio da edição não se perde). Sem tela ainda:
  PV máx. manual, bônus de CA, XP.
- **Editar personagem** (ADR 0033): `/fichas/:id/editar` = o criador com a ficha dentro, muda tudo; salvar
  não desfaz o que o mestre mudou no meio. Subclasse do SRD que dá proficiência (Vida: armadura pesada;
  Conhecimento: 3 perícias) e perícias de subclasse de Nysara agora contam (`rules/subclass.go`).
- **E-mail na conta e "esqueci a senha"** (ADR 0034): entra com nome ou e-mail; código de 8 dígitos por
  e-mail; SMTP no `.env` (sem ele, desligado).
- **Login com Google por código** (ADR 0035): fluxo das TVs, sem domínio nem HTTPS; `GOOGLE_CLIENT_*` no `.env`
  (sem isso, o botão some). Ainda não testado com o Google de verdade.
- **Imagens do Mundo** (ADR 0036): centro e zoom escolhidos no editor, com prévias; personagem com o retrato
  inteiro à esquerda e os textos à direita. Migração 00021.
- **Tela de entrada** (ADR 0037): imagem de fundo trocada em `/admin`, formulário em vidro, versão do app (de
  `web/package.json`, 4.0.0). Migração 00022. A imagem escolhida está em `server/data/` (fora do git), para enviar.
- **Compêndio com barra lateral** (ADR 0032): tipos em grupos à esquerda e subtipos em árvore (magias por
  efeito tirado do texto — cura, fogo…; equipamento por subcategoria; monstros por tipo; itens mágicos por
  categoria). Meta novo → `importerVersion` 6: a API **reimporta o compêndio** na próxima subida.

## Agora
- **Plano F** (lore nova do Nathan, 2026-12-02), uma parte por vez:
  1. ~~Antecedentes clássicos~~ ✅
  2. ~~Sub-raças~~ ✅: trocar as de Nysara pelas conhecidas do D&D (Mountain Dwarf, Wood Elf, Stout Halfling…)
     com nomes trocados e texto próprio.
  3. ~~Lore~~ ✅: reescrever a Prisão Eterna com a história do Nathan — necromante **Varlosh** (não Malvorn),
     **Nysara é dragoa e maligna**; Varlosh sacrifica pessoas de outras dimensões que já iam morrer para
     mantê-la presa; os jogadores eram o sacrifício e acordaram antes (camas de pedra em círculo, sala de
     ritual, mortos-vivos pequenos); Nysara marca a mão de cada um (para falar com eles) e abre um portal
     para o mundo de **Crafta**; acordam numa ilha; missão: achar as **duas partes da espada antiga de
     Nysara** para soltá-la; reviravolta: solta, ela quer transformar Crafta no inferno dela.
- **Plano E** (pedido de 2026-12-02), uma parte por vez:
  1. ~~Campanhas~~ ✅
  2. ~~Tela de jogo~~ ✅ do mestre: heróis da campanha ativa com PV/condições/descansos; jogador continua
     mexendo no próprio herói pela ficha; tudo ao vivo (WebSocket).
  3. ~~Descanso curto~~ ✅ de verdade: gastar dados de vida (jogador rola, digita o resultado → cura).
  4. ~~Ficha~~ ✅: retrato inteiro de fundo com degradê de baixo para cima e nome/classe por cima.
  5. ~~Antecedentes~~ ✅: o SRD só tem Acólito → criar vários originais (pacote Nysara, em inglês).
  6. ~~Prisão Eterna~~ ✅: lore no Mundo (masmorra sangrenta, necromante, dragão Nysara aprisionado) e dois
     tipos de mapa: *mapa de mesa* (batalha, já existe) e *imagem do lugar* (fundo de roleplay, o Nathan
     traz a arte e destaca a sala).
- **Plano D4 — Criador + ficha** (revisão de 2026-12-01; Nathan escolheu: retrato do PERSONAGEM,
  painel de sessão, magias, visual da ficha; classes são prioridade). Uma parte por vez:
  - ~~D4a~~ ✅ classes no criador (cartões ricos + detalhe da classe) + retrato já no criador
    (envia depois de criar) + cabeçalho da ficha com retrato grande.
  - ~~D4b~~ ✅ visual da ficha (ficha técnica, salvaguardas/perícias compactas, recursos com descrição,
    inventário com peso/moedas, sem emojis).
  - ~~D4c~~ ✅ painel de sessão (PV dano/cura, PV temp., testes contra a morte, condições, inspiração,
    espaços gastos) — campos novos + rota PATCH própria.
  - ~~D4d~~ ✅ magias (passo no criador + aba na ficha; limites de truques/conhecidas/preparadas) —
    `sheet.spells` já existe no banco, sem tela.
- Conferir no navegador D1/D2a/D2b (o painel do Claude não tem login).
- Compêndio: equipamento/item mágico/raça/sub-raça/subclasse ainda no layout antigo (usam o `KV` novo).
- Futuro: **tradutor** do conteúdo (ADR 0026, consequências) e tela de **subir de nível**.
- Futuro (pedido do Nathan): **imagem para cada magia e cada equipamento** — os cartões e janelas do
  criador já têm o lugar do ícone, que pode virar a foto.

## Próximas partes (roadmap)
- **v5** (pedida em 2026-12-07; uma parte por vez):
  1. ~~Escolhas de cada classe~~ ✅ (ADR 0038): criar, editar, subir de nível e ver na ficha.
  2. ~~Campanhas separadas~~ ✅ (ADR 0039, migração 00023): escolher a campanha ao entrar, mestre e participantes por
     campanha, duas mesas ao mesmo tempo. **Não existe mais campanha ativa, `table_state` nem `is_master`.**
  3. ~~Pacotes por campanha~~ ✅ (ADR 0040, migração 00024): o mestre liga os pacotes, o compêndio abre por pacote, o
     criador segue a campanha e o conteúdo da mesa é de cada campanha (`compendium_entries.campaign_id`).
  4. ~~Pacote Original~~ ✅ (ADR 0041, migração 00025): 28 subclasses, 41 talentos e 48 monstros com texto próprio; o
     Pacote Nysara virou **Common Pack**. Recurso de subclasse e talento podem pedir escolha; Spellblade e Mystic
     Cutpurse conjuram; magia de patrono só entra na lista do bruxo.
  5. ~~Conta~~ ✅ (ADR 0042, migração 00026): foto, nome, papel, fichas e campanhas da pessoa em `/conta`.
  6. ~~Tela única do mestre~~ ✅ (ADR 0043): `/mestre` junta sessão, mapa, grade, névoa, heróis e monstros.
     `MapWorkspace` serve para jogar e preparar; `TokenPanel` não existe mais.
  v5 completa: `web/package.json` em 5.0.0.
  Depois da parte 6: **combate no mapa** ✅ (ADR 0044, migração 00027): PV dos monstros, iniciativa, turnos, ordem na mesa.
  **Escolhas junto da classe** ✅ (ADR 0045): um lugar só por escolha, textos em português nas opções, antecedentes e tendência.
  **Conta, temas e recorte** ✅ (ADR 0046, migração 00028): conta com menu, 6 temas, tamanho do texto, recorte do retrato e da foto.
  **Imagem do Mundo deitada ou em pé** ✅ (ADR 0047, migração 00029): banner ou retrato em qualquer entrada, com recorte da página e do cartão.
  **Auxílios da sessão** ✅ (ADR 0048, migração 00030): bastidores, congelar a mesa, ficha e inventário numa janela, nível do grupo, notas.
- **Etapa de design** (ADR 0025): D1 fundação ✅ · D2+ telas, uma por vez.

## Ideias para depois
- Traduzir nomes de magias/itens/monstros para pt (busca por "Bola de Fogo").
- Jogador mover o próprio token pelo celular.
- `avahi` no notebook para `http://rpg.local`.
- Câmera ao vivo: mandar o zoom relativo à largura da tela (hoje monitor maior mostra mais área).
- Tokens: condições nos monstros, régua livre (medir sem mover).
- Névoa: visão automática pelos tokens; pincel; desfazer.
- HTTPS na LAN (Caddy/mkcert ou domínio com DNS-01) para PWA completo no Android.
- Code splitting do front (bundle > 500 kB: Konva + compêndio + markdown).
- Mundo: aviso ao vivo quando algo é revelado; seções secretas dentro do texto; linha do tempo.
- Common Pack: raças próprias de Nysara; nomes de magias em português.
- Testes de integração da API (Go `httptest` + Postgres) — hoje manuais com curl;
  o motor de regras já tem testes unitários.
- Motor: itens mágicos e outros traços que hoje são só texto.
- Open5e: Tome of Heroes (raças/classes/antecedentes) exige mapear regras.
- Assistente: ouro inicial alternativo.
- Limite de tentativas de login (não prioritário).

## Ambiente de execução
- **Alvo:** notebook Linux do Nathan (Docker nativo). **Dev:** PC Windows (Docker Desktop).

## Armadilhas conhecidas
- `TEST_EMPTY_DATABASE_URL` (teste das campanhas) **grava**: só Postgres vazio e descartável. `TEST_DATABASE_URL` só lê.
- **Vite no OneDrive** às vezes não percebe mudança de arquivo (serve o módulo velho mesmo recarregando).
  Reiniciar o dev server resolve; se ficar frequente, `server.watch.usePolling: true` no `vite.config.ts`.
- Classe global `.actions` (botões do cabeçalho) colide com nomes genéricos — usar nomes específicos.
- Teste de integração do compêndio: `TEST_DATABASE_URL=postgres://rpg:<senha do .env>@127.0.0.1:5432/rpg?sslmode=disable go test ./internal/compendium/`.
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
