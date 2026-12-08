# 0028 — Campanhas (mundo, mapas e heróis por campanha)

- **Status:** Aceita; a "campanha ativa" foi substituída pela ADR 0039
- **Data:** 2026-12-02

## Contexto
Mundo, mapas e fichas eram globais. O Nathan quer separar a lore por campanha e ter uma tela de jogo
com "os heróis daquela campanha".

## Opções consideradas (escolha do Nathan)
- **Mundo, mapas e heróis por campanha** (escolhida); compêndio/conteúdo da mesa continuam globais.
- Só mundo e mapas (a tela de jogo não saberia quem joga).
- Tudo por campanha, até regras da casa (duplicação demais).

## Decisão
- Tabela `campaigns`; **uma campanha ativa** em `table_state.active_campaign_id` (a linha única que já
  guarda o mapa ativo). Função SQL `active_campaign()`.
- `world_entries.campaign_id` e `maps.campaign_id` NOT NULL com **DEFAULT active_campaign()**: os
  INSERTs existentes caem na ativa sem mudar Go. FK RESTRICT (apagar campanha não leva a lore junto).
  Slug do mundo único **por campanha**.
- `characters.campaign_id` NULL = "fora de campanha" (herói guardado); DEFAULT a ativa; ON DELETE SET NULL.
- A API de mundo/mapas mostra **só a campanha ativa** (as rotas não mudaram). Para preparar outra
  campanha o mestre a torna ativa. Trocar a ativa tira da mesa um mapa de outra campanha e avisa a mesa
  (WebSocket).
- Rotas: `GET /api/campaigns` (todos), `POST`, `PUT /{id}`, `DELETE /{id}` (só vazia de mundo/mapas e não
  ativa), `PUT /api/campaigns/active`, `PUT /api/characters/{id}/campaign` (dono/mestre).
- Migração `00013`: cria "Nysara Hell" e põe nela tudo o que existia.
- Front: `/mestre/campanhas`, etiqueta da campanha ativa no topo, Fichas filtra "Heróis de X / Todas",
  ficha tem seletor de campanha.

## Consequências
- Mestre não edita a lore de uma campanha sem torná-la ativa (simples; se incomodar, um `?campaign=`).
- Tokens de personagens de outra campanha ainda podem ser postos no mapa (não bloqueado).
