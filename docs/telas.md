# Telas do RPG Table

Mapa de todas as telas: o que cada uma **tem**, o que **precisa** (API) e o **estado**.
Rotas definidas em `web/src/router.tsx`. Visual: fundação do DESIGN.md aplicada (D1, ADR 0025); ajuste fino tela por tela nas próximas partes.

Legenda: ✅ funcionando · 🟡 esqueleto funcional (melhora em parte futura) · 🚧 placeholder

## Entrada (sem login)

| Rota | Tela | Tem | Precisa (API) | Estado |
|---|---|---|---|---|
| `/setup` | Primeiro acesso | cria a conta admin (que começa como mestre) | `POST /api/setup` | ✅ |
| `/login` | Entrar | usuário/senha; volta para a página que o usuário tentou abrir (`?next=`) | `POST /api/login` | ✅ |
| `/cadastro` | Criar conta | cadastro aberto de jogador | `POST /api/register` | ✅ |

Regras de navegação: se o sistema não tem admin, tudo vai para `/setup`; telas logadas sem
sessão vão para `/login?next=...`; logado em `/login` volta para `/`.

## App (logado) — menu: Fichas · Compêndio · Mundo · Mestre* · Admin* · Mesa ↗ · conta · Sair

| Rota | Tela | Tem | Precisa (API) | Estado |
|---|---|---|---|---|
| `/` | Início | minhas fichas, "nova ficha", atalhos; sessão ao vivo | `GET /api/characters` | 🟡 (sessão ao vivo: depois) |
| `/fichas` | Fichas do grupo | cards (foto, raça, classe, nível, dono); filtro "só as minhas" | `GET /api/characters` | ✅ |
| `/fichas/nova` | Criador guiado | 8 passos (Raça → Classe → Atributos → Antecedente → Perícias e escolhas → Equipamento → Detalhes → Revisão); preview lateral; rascunho salvo no navegador | `GET /api/builder/options`, `POST /api/characters/preview`, `POST /api/characters` | ✅ |
| `/fichas/nova/livre` | Modo livre | formulário com tudo de uma vez + resultado ao vivo | `POST /api/characters/preview`, `POST /api/characters` | ✅ |
| `/fichas/:id` | Ficha | **dono/mestre:** atributos, CA/PV/iniciativa/deslocamento/proficiência/percepção, abas Combate, Perícias, Inventário (item mostra o que faz), Recursos, História, Notas, avisos, trocar foto, editar, apagar. **Outros:** só resumo público (foto, raça/classe, história, aparência) | `GET /api/characters/{id}`, `POST .../photo`, `DELETE` | ✅ |
| `/fichas/:id/editar` | Editar ficha | o mesmo formulário da nova ficha, carregado | `PUT /api/characters/{id}` | 🟡 |
| `/compendio` | Compêndio | busca (pt/en, sem acento), filtros por tipo e por livro (SRD, Tome of Beasts..., 🏠 Da mesa), resumo por linha, paginação; filtros na URL | `GET /api/compendium`, `.../kinds` | ✅ |
| `/compendio/:kind/:slug` | Entrada | layouts para magia, monstro (bloco de estatísticas), equipamento, item mágico, classe, raça; genérico para o resto; links entre referências | `GET /api/compendium/{kind}/{slug}` | ✅ |
| `/mundo` | Mundo | abas por tipo (lugares, facções, personagens, eventos, lore), busca, cartões; mestre: 🔒/👁 revelar, ＋ nova | `GET /api/world` | ✅ |
| `/mundo/:slug` | Entrada do Mundo | caminho (dentro de…), texto Markdown com [[links]], imagem, "dentro de", "mencionado em"; mestre: notas secretas, mapa (mostrar na mesa), ficha de combate, apagar | `GET /api/world/{slug}` | ✅ |
| `/mundo/nova`, `/mundo/:slug/editar`* | Editar entrada | tipo (com modelo de seções), título, dentro de, resumo, texto + prévia, só o mestre (revelada, notas, mapa, ficha), imagem | `POST/PUT/PATCH/DELETE /api/world…` | ✅ |
| `/conta` | Minha conta | papel atual, trocar senha | `PUT /api/me/password` | ✅ |
| `/convidar` | Convidar | QR code + endereço para o próximo primo; como instalar o app | `GET /api/health` | ✅ |
| `/creditos` | Créditos | atribuição CC-BY do SRD + MIT do 5e-database | `GET /api/compendium/credits` | ✅ |
| `/mestre`* | Painel do mestre | conteúdo da mesa ✅; mapas, sessão ao vivo, encontros 🚧 | — | 🟡 Partes 9–11 |
| `/mestre/conteudo`* | Conteúdo da mesa | lista do que a mesa cadastrou + "novo" por tipo | `GET /api/compendium?source=mesa` | ✅ |
| `/mestre/conteudo/novo/:kind`* | Cadastrar | formulário do tipo (mecânica + resumo + página) | `POST /api/compendium/mesa` | ✅ |
| `/mestre/conteudo/:kind/:slug/editar`* | Editar | mesmo formulário, carregado; apagar | `PUT/DELETE /api/compendium/mesa/{id}` | ✅ |
| `/mestre/mapas`* | Mapas | enviar imagem (até 25 MB), lista com miniatura, mostrar/tirar da mesa, apagar | `GET/POST /api/maps`, `PUT /api/table/active`, `DELETE` | ✅ |
| `/mestre/mapas/:id`* | Controle do mapa | canvas com zoom/arraste; grid (tamanho, deslocamento, alinhar pelo clique, mostrar); pés por quadrado e diagonal; enviar visão / mapa inteiro / 📡 mesa segue minha visão ao vivo; quem está conectado; **tokens** (colocar personagem/monstro/marcador, arrastar com régua, ocultar, tamanho, remover); **névoa** (ligar, revelar/cobrir por retângulo, tudo, prévia da mesa) | `GET/PUT /api/maps/{id}`, `PUT .../view`, `WS /api/ws` | ✅ |
| `/admin`* | Admin | mestre atual / "ninguém mestra"; contas: tornar mestre, resetar senha, apagar | `GET /api/users`, `PUT /api/master`, `PUT .../password`, `DELETE` | ✅ |
| `*` | 404 | link para o início | — | ✅ |

\* aparece só para quem tem o papel (mestre / admin). O backend também bloqueia.

## Mesa (monitor)

| Rota | Tela | Tem | Precisa | Estado |
|---|---|---|---|---|
| `/mesa` | Tela da mesa | mapa ativo em tela cheia na câmera do mestre; tokens visíveis e régua quando o mestre arrasta; névoa opaca (tokens na névoa nem chegam); sem mapa: QR code + endereço para os primos; tecla Q = QR por cima do mapa; duplo clique = tela cheia | `GET /api/table` + `WS /api/ws` (tempo real; aviso "sem conexão" e reconexão automática) | 🟡 |
