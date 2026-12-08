# 0029 — Tela de campanhas: o mundo por seção e a lore como linha do tempo

- **Status:** Aceita; a "campanha ativa" foi substituída pela ADR 0039
- **Data:** 2026-12-02

## Contexto
O Nathan pediu para reorganizar as telas: no topo ficam Início, Fichas e Compêndio, e entra **Campanhas**
no lugar de Mundo. Ao abrir uma campanha, aparece à esquerda o menu **Lugares, Facções, Personagens,
Eventos e Lore**, com um botão de voltar em cada tela. Os lugares têm **banner** (a imagem) e
**sub-lugares** (a Câmara de Nysara fica dentro da Prisão Eterna). Os **eventos ficam dentro de cada
lore**, e a lore vai sendo atualizada conforme a história, ligando personagens e lugares, "quase como uma
linha do tempo".

## Decisão
- **Rotas** (front): `/campanhas` (lista: todos veem; o mestre cria, edita, apaga e escolhe a ativa),
  `/campanhas/:cid` (visão geral: resumo, uma porta por seção, heróis), `/campanhas/:cid/:secao`
  (`lugares|faccoes|personagens|eventos|lore`), `/campanhas/:cid/e/:slug` (entrada),
  `/campanhas/:cid/nova?tipo=&dentro=` e `/campanhas/:cid/e/:slug/editar` (mestre).
  `/mundo`, `/mundo/:slug` e `/mestre/campanhas` **redirecionam** (links antigos continuam valendo).
- **A API do mundo passa a receber a campanha** (`?campaign=<id>` em todas as rotas `/api/world…`; sem
  o parâmetro = a ativa). Assim dá para abrir o mundo de qualquer campanha sem trocar a ativa (que mexe na
  mesa de todos). As consultas trocaram `active_campaign()` por um parâmetro. Pai e mapa de uma entrada
  precisam ser **da mesma campanha**. O jogador vê o que foi revelado de qualquer campanha (o segredo
  continua sendo 404).
- **Linha do tempo** (migração `00017`): `world_entries.position` (ordem entre irmãos: mesma campanha,
  mesmo tipo, mesmo "dentro de") e `period` ("quando" no jogo, texto livre: "Dia 1", "Sessão 3").
  Entrada nova vai para o fim; mudar de tipo ou de "dentro de" também. `POST /api/world/{slug}/move`
  `{"dir": -1|1}` sobe/desce e renumera os irmãos 1..n numa transação.
- **Lore = capítulos; eventos = dentro do capítulo** (via `parent_id`, que já existia). A seção Lore
  mostra os capítulos em ordem com os eventos de cada um dentro; a seção Eventos mostra os mesmos eventos
  agrupados por capítulo (e os "sem capítulo" no fim). Cada item mostra **quem e onde** como chips: os
  `[[links]]` do texto. Para isso a lista (`GET /api/world`) devolve `links` **já resolvidos para slugs que
  quem lê pode ver** (o servidor filtra; link para segredo some e não vaza o nome).
- **Lugares**: os de cima em banner grande, os de dentro numa fileira de banners menores logo abaixo; o
  terceiro nível aparece na página do lugar ("Dentro de…"). A imagem da entrada vira o **banner** no topo
  da página dela. Sem imagem, o ícone do tipo bem apagado (mesma ideia do cartão de herói).
- **Voltar**: `Page` ganhou `back` (`BackLink`, acima do título). Sempre para o nível de cima: entrada →
  o lugar/capítulo de cima, senão a seção; seção → a campanha; campanha → Campanhas.
- Ícones dos tipos trocados de emoji para lucide (MapPin, Flag, UserRound, CalendarDays, BookOpen).
- Mapas: a lista de mapas continua sendo da campanha ativa; ligar um mapa a uma entrada só aparece no
  formulário quando a campanha é a ativa.

## Opções consideradas
- Abrir uma campanha = torná-la ativa (sem mudar a API). Descartado: trocaria a mesa de todo mundo só
  para o mestre ler a lore de outra campanha.
- Tipo novo "capítulo". Descartado: a lore já é o capítulo; o evento fica "dentro" dela com o `parent_id`.
- Ordem por data no jogo. Descartado: cada campanha conta o tempo de um jeito; `period` é só o rótulo e a
  ordem é manual (subir/descer).

## Consequências
- A lore existente ganhou dois capítulos (secretos): **Ato I — A Prisão Eterna** (com O Despertar, "Dia 1")
  e **Ato II — A Busca pela Espada** (com A Libertação de Nysara, "ainda não aconteceu"). Marca, Espada e
  Sacrifícios seguem como lore solta (conceitos), depois dos atos.
- A seção ativa do menu lateral não acende dentro de uma entrada (`/e/:slug`); o caminho (breadcrumbs) e o
  voltar cobrem isso.
