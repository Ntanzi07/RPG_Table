# 0040 — Pacotes por campanha

- **Status:** Aceita (muda o alcance do conteúdo da mesa da ADR 0016; fecha a pendência da ADR 0039)
- **Data:** 2026-12-07

## Contexto
O compêndio misturava doze livros para todo mundo, e o mestre de qualquer campanha editava o conteúdo da mesa de todas.
Nathan quer controlar os pacotes de cada campanha e ver o compêndio separado por pacote.

## Decisão
- **Pacote = `source`** de `compendium_entries`. O SRD é a base e vale sempre; `campaigns.packages` guarda os outros que o
  mestre ligou, em `/campanhas/:cid`. Salva na hora.
- **Conteúdo da mesa é de uma campanha:** `compendium_entries.campaign_id`, preenchido só em `source='mesa'`.
- **Listas filtradas no servidor** (`contentScope`): busca, tipos, filtros, criador e magias mostram o SRD, os pacotes
  ligados e a mesa da campanha. Fora de campanha: todos os pacotes, sem conteúdo da mesa.
- **Desligar só esconde das listas.** A entrada ainda abre pelo endereço e o motor ainda calcula: uma ficha pronta não
  quebra. Já o conteúdo da mesa de outra campanha não existe (404).
- **Motor:** um catálogo com todos os pacotes e uma camada por campanha (`Catalog.Layer`) com o conteúdo da mesa dela.
- **A ficha usa a campanha dela,** mesmo aberta de dentro de outra (`ContentCampaign` em `lib/campaign.ts`).
- **Tela:** `/compendio` abre com um cartão por pacote. Com um escolhido, tipos e filtros contam só o que é dele. Saiu o
  "incluir outros livros" das magias: quem decide é o mestre.

## Consequências
- Migração 00024: as campanhas que já existem continuam com todos os pacotes, e cada uma fica com uma cópia do conteúdo
  da mesa. Campanha nova nasce com SRD + Common Pack (o antigo Pacote Nysara) e, desde a ADR 0041, o Pacote Original.
- Campanha com conteúdo da mesa não se apaga (antes só mundo e mapas impediam).
- Ficha que sai da campanha perde o conteúdo da mesa dela: a raça da casa vira aviso na ficha até ela voltar.
- O servidor não recusa ficha feita com pacote desligado (por exemplo, criada fora de campanha e levada depois).
- Dois pacotes com o mesmo slug ainda disputam um lugar no motor (o SRD ganha). Cuidar disso no Pacote Original.
