# 0039 — Uma mesa por campanha

- **Status:** Aceita (substitui a "campanha ativa" das ADRs 0028 e 0029 e o mestre único da ADR 0010)
- **Data:** 2026-12-07

## Contexto
O site tinha uma mesa só: uma campanha ativa, um mestre, um mapa em jogo. Nathan quer escolher a campanha ao entrar,
com duas mesas ao mesmo tempo. Escolhas dele: cada um entra na sua; o mestre adiciona os participantes; um mestre por
campanha.

## Decisão
- **Banco (migração 00023):** `campaigns` ganhou `master_id`, `active_map_id` e `active_scene_id`; `campaign_members` diz
  quem joga. Saíram `table_state`, `active_campaign()` e `users.is_master`.
- **Quem cria a campanha é o mestre dela.** Qualquer conta pode criar. O admin só cuida das contas e, em `/admin`, passa
  uma campanha para outra pessoa (quem mestrava vira jogador). Conta de mestre não se apaga antes disso.
- **A requisição diz a campanha:** cabeçalho `X-Campaign`, ou `?campaign=` no WebSocket. `requireMember` e `requireMaster`
  conferem o papel no banco a cada pedido. Para quem está de fora, a campanha não existe (404). Guardar a campanha na
  conta impediria duas abas em campanhas diferentes.
- **No navegador:** `lib/campaign.ts` guarda a campanha da aba e a última usada. Pelo início ou pelo login, a pessoa
  escolhe; um link direto usa a última. A TV abre `/mesa?campanha=…`, sempre a mesa certa.
- **Tempo real:** cada conexão tem uma sala (a campanha). Mesa, câmera, arraste e presença ficam na sala.
- **Fichas:** o papel é o da campanha da ficha. Veem a ficha o dono e quem está na campanha dela. Só entra em campanha de
  que o dono participa.
- **Remover alguém** solta as fichas da pessoa, tira os tokens dela e derruba a conexão aberta.
- **Adicionar é pelo nome de usuário exato,** sem lista de contas e sem aceitar e-mail.

## Consequências
- Na migração, as campanhas ficam com o mestre atual (ou o admin) e todas as contas existentes entram como participantes:
  ninguém perde acesso. O mestre remove quem não joga.
- Compêndio e conteúdo da mesa por campanha: ADR 0040.
- O cartão "App no celular" saiu; o service worker continua.
- Teste: `TEST_EMPTY_DATABASE_URL=… go test ./internal/httpapi -run Separate`, sempre num Postgres vazio (ele grava).
