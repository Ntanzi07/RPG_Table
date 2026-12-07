# Telas do RPG Table

Mapa de todas as telas: o que cada uma **tem**, o que **precisa** (API) e o **estado**.
Rotas definidas em `web/src/router.tsx`. Visual: fundação do DESIGN.md aplicada (D1, ADR 0025); ajuste fino tela por tela nas próximas partes.

Legenda: ✅ funcionando · 🟡 esqueleto funcional (melhora em parte futura) · 🚧 placeholder

## Entrada (sem login)

| Rota | Tela | Tem | Precisa (API) | Estado |
|---|---|---|---|---|
| `/setup` | Primeiro acesso | cria a conta admin (que começa como mestre) | `POST /api/setup` | ✅ |
| `/login` | Entrar | nome ou e-mail + senha (olho para mostrar); "Esqueci a senha"; "Entrar com Google" (código em google.com/device; na 1ª vez cria conta ou liga à que já existe, ADR 0035); volta para a página que o usuário tentou abrir (`?next=`) | `POST /api/login` | ✅ |
| `/cadastro` | Criar conta | cadastro aberto de jogador; e-mail opcional | `POST /api/register` | ✅ |
| `/esqueci-senha` | Esqueci a senha (ADR 0034) | pede o código por e-mail, digita o código e a senha nova, já entra; sem SMTP, manda falar com o admin | `POST /api/password/forgot`, `POST /api/password/reset` | ✅ |

Regras de navegação: se o sistema não tem admin, tudo vai para `/setup`; telas logadas sem
sessão vão para `/login?next=...`; logado em `/login` volta para `/`.

## App (logado) — menu: Início · Fichas · Compêndio · Campanhas · Mestre* · Admin* · Mesa ↗ · conta · Sair

| Rota | Tela | Tem | Precisa (API) | Estado |
|---|---|---|---|---|
| `/` | Início | minhas fichas, "nova ficha", atalhos; sessão ao vivo | `GET /api/characters` | 🟡 (sessão ao vivo: depois) |
| `/fichas` | Fichas do grupo | cards (foto, raça, classe, nível, dono); filtro "só as minhas" | `GET /api/characters` | ✅ |
| `/fichas/nova` | Criador guiado | 9 passos (Raça → Classe ⇢ *Nível e subclasse* (subtela, tracejada na linha do tempo) → Atributos → Antecedente → Perícias e escolhas → Equipamento → Magias ⇢ *Truques* (somem se a classe não tem o que escolher no nível) → Detalhes → Revisão) numa linha do tempo clicável; barra fixa embaixo (Voltar / Próximo; no último passo vira **Criar personagem**); traços da raça e sub-raça em cartões; o que a classe dá + resumo do nível escolhido; itens e magias em cartões com janela de detalhes; preview lateral (no celular: botão flutuante no canto de cima que abre os números); classes em 2 colunas compactas no celular; rascunho salvo no navegador | `GET /api/builder/options`, `POST /api/characters/preview`, `POST /api/characters` | ✅ |
| `/fichas/nova/livre` | (removida) | redireciona para `/fichas/nova`; o formulário livre foi apagado (ADR 0030) | `POST /api/characters/preview`, `POST /api/characters` | ✅ |
| `/fichas/:id` | Ficha | **dono/mestre:** atributos, CA/PV/iniciativa/deslocamento/proficiência/percepção, abas Combate, Perícias, Inventário (item mostra o que faz; −/+, equipar, tirar, adicionar, moedas — salva no clique), Recursos, História (Editar: nome, alinhamento, textos), Notas (Salvar/Desfazer), avisos, trocar foto, apagar; aviso de nível novo → subir de nível. **Outros:** só resumo público (foto, raça/classe, história, aparência) | `GET /api/characters/{id}`, `PATCH /api/characters/{id}` (ADR 0031), `POST .../photo`, `DELETE` | ✅ |
| `/fichas/:id/editar` | Editar personagem (ADR 0033) | o criador guiado com a ficha dentro; Salvar em todos os passos; mais: outras classes, ajustes de atributo, proficiências fora da regra, inventário e moedas reais, notas, XP, PV máximos e CA à mão; pergunta antes de sair sem salvar | `GET/PUT /api/characters/{id}`, `POST .../photo` | ✅ |
| `/fichas/:id/subir-nivel` | Subir de nível (ADR 0030) | depois que o mestre sobe o nível: antes → depois (PV, proficiência, dados de vida, magias, espaços), recursos novos, e só as escolhas do nível (subclasse, aumento de atributo, magias); Concluir grava e apaga o aviso, Depois volta | `GET /api/characters/{id}`, `POST /api/characters/preview`, `GET /api/builder/progression`, `PUT /api/characters/{id}`, `PATCH …/session` | ✅ |
| `/compendio` | Compêndio (ADR 0032) | barra à esquerda com os tipos em grupos (Jogo/Personagem/Regras) e os subtipos do escolhido (magias por efeito: cura, fogo…; monstros por tipo; equipamento por subcategoria; itens mágicos por categoria); no celular, duas faixas; busca (pt/en, sem acento), livro, filtros do tipo, resumo por linha, paginação; tudo na URL | `GET /api/compendium`, `.../kinds`, `.../facets` | ✅ |
| `/compendio/:kind/:slug` | Entrada | layouts para magia, monstro (bloco de estatísticas), equipamento, item mágico, classe (com tabela 1–20 e subclasse escolhível), raça; genérico para o resto; links entre referências | `GET /api/compendium/{kind}/{slug}` | ✅ |
| `/campanhas` | Campanhas | cartões (resumo, heróis/mundo/mapas, ativa); abrir; mestre: nova, editar, tornar ativa, apagar (só vazia) | `GET/POST/PUT/DELETE /api/campaigns…` | ✅ |
| `/campanhas/:cid` | Campanha — visão geral | menu à esquerda (Visão geral, Lugares, Facções, Personagens, Eventos, Lore, com contagem; no celular vira faixa que rola); resumo; uma porta por seção com amostra; heróis da campanha; voltar → Campanhas | `GET /api/world?campaign=`, `GET /api/characters` | ✅ |
| `/campanhas/:cid/:secao` | Seção do mundo | **lugares**: banner grande + os de dentro em banners menores; **facções/personagens**: grade de banners; **eventos**: linha do tempo por capítulo; **lore**: capítulos em ordem com os eventos dentro e "quem e onde" (chips dos [[links]]); busca com mais de 6; mestre: ＋ novo, revelar/esconder, subir/descer na linha do tempo; voltar → campanha | `GET /api/world?campaign=`, `PATCH`, `POST …/move` | ✅ |
| `/campanhas/:cid/e/:slug` | Entrada do mundo | banner com a imagem (personagem: retrato inteiro à esquerda, textos à direita, ADR 0036), caminho, tipo · quando; texto Markdown com [[links]]; "dentro de" em banners; linha do tempo dos eventos (capítulo); "mencionado em"; mestre: revelar, editar, ＋ lugar dentro / ＋ evento no capítulo, notas secretas, mapa (campanha ativa), ficha de combate, apagar; voltar → o de cima ou a seção | `GET /api/world/{slug}?campaign=` | ✅ |
| `/campanhas/:cid/nova`, `…/e/:slug/editar`* | Editar entrada | tipo (com modelo), título, dentro de (sugeridos por tipo), resumo, quando (evento/lore), texto + prévia, só o mestre (revelada, notas, mapa, ficha), imagem com centro e zoom e prévia dos cortes, enviada ao salvar (ADR 0036) | `POST/PUT/DELETE /api/world…?campaign=` | ✅ |
| `/mundo`, `/mundo/:slug`, `/mestre/campanhas` | (antigos) | redirecionam para a campanha ativa / Campanhas | — | ✅ |
| `/conta` | Minha conta | papel atual, e-mail, criar/trocar senha, ligar/desligar o Google | `PUT /api/me/email`, `PUT /api/me/password` | ✅ |
| `/convidar` | Convidar | QR code + endereço para o próximo jogador; como instalar o app | `GET /api/health` | ✅ |
| `/creditos` | Créditos | atribuição CC-BY do SRD + MIT do 5e-database | `GET /api/compendium/credits` | ✅ |
| `/mestre`* | Painel da sessão (ADR 0030) | heróis da campanha ativa (PV, condições, descanso individual e do grupo, subir de nível, conectado); na mesa agora + cenários (lugares do Mundo com imagem) / mapas de batalha com um clique; conectados e telas abertas; atalhos de preparo. `/mestre/jogo` redireciona | `GET /api/game`, `GET /api/maps`, `GET /api/table/scenes`, `PUT /api/table/active`, `PATCH /api/characters/{id}/session`, `POST /api/characters/{id}/level-up`, WS | ✅ |
| `/mestre/conteudo`* | Conteúdo da mesa | lista do que a mesa cadastrou + "novo" por tipo | `GET /api/compendium?source=mesa` | ✅ |
| `/mestre/conteudo/novo/:kind`* | Cadastrar | formulário do tipo (mecânica + resumo + página) | `POST /api/compendium/mesa` | ✅ |
| `/mestre/conteudo/:kind/:slug/editar`* | Editar | mesmo formulário, carregado; apagar | `PUT/DELETE /api/compendium/mesa/{id}` | ✅ |
| `/mestre/mapas`* | Mapas | enviar imagem (até 25 MB), lista com miniatura, mostrar/tirar da mesa, apagar | `GET/POST /api/maps`, `PUT /api/table/active`, `DELETE` | ✅ |
| `/mestre/mapas/:id`* | Controle do mapa | canvas com zoom/arraste; grid (tamanho, deslocamento, alinhar pelo clique, mostrar); pés por quadrado e diagonal; enviar visão / mapa inteiro / 📡 mesa segue minha visão ao vivo; quem está conectado; **tokens** (colocar personagem/monstro/marcador, arrastar com régua, ocultar, tamanho, remover; arraste para no **deslocamento** do token — área de alcance + "25/30 pés", ímã na borda, Alt ou "🧲 parar no deslocamento" desligado = livre); **névoa** (ligar, revelar/cobrir por retângulo, tudo, prévia da mesa) | `GET/PUT /api/maps/{id}`, `PUT .../view`, `WS /api/ws` | ✅ |
| `/admin`* | Admin | mestre atual / "ninguém mestra"; envio de e-mail (ligado? testar); imagem de fundo da tela de entrada, com centro e zoom (ADR 0037); contas (com e-mail): tornar mestre, resetar senha, apagar | `GET /api/users`, `PUT /api/master`, `PUT`/`DELETE /api/login-image`, `PUT .../password`, `DELETE` | ✅ |
| `*` | 404 | link para o início | — | ✅ |

\* aparece só para quem tem o papel (mestre / admin). O backend também bloqueia.

## Mesa (monitor)

| Rota | Tela | Tem | Precisa | Estado |
|---|---|---|---|---|
| `/mesa` | Tela da mesa | cenário (lugar do Mundo): só a ilustração, sem grade; mapa ativo em tela cheia na câmera do mestre; tokens visíveis e régua quando o mestre arrasta; névoa opaca (tokens na névoa nem chegam); sem mapa: QR code + endereço para os jogadores; tecla Q = QR por cima do mapa; duplo clique = tela cheia | `GET /api/table` + `WS /api/ws` (tempo real; aviso "sem conexão" e reconexão automática) | 🟡 |
