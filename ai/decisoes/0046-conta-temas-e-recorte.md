# 0046 — Conta com menu, temas e recorte de imagem

- **Status:** Aceita (muda o layout da 0042 e o "tema só escuro" da 0025)
- **Data:** 2026-12-08

## Contexto
A conta juntava tudo numa página, com três cartões desiguais no fim. Só havia tema escuro. Retrato e foto eram cortados
pelo centro, e quem enviava a imagem não escolhia o que aparecia.

## Decisão
- **Conta com menu à esquerda** (`/conta/:secao?`): Perfil, E-mail e senha, Aparência, Fichas e campanhas. Cada
  configuração é uma linha: o que é | o controle. Novo: sair dos outros aparelhos (`DELETE /api/me/sessions`).
- **Aparência por aparelho** (`lib/settings.ts`, `localStorage`), não por conta: o celular pode ser claro e a TV escura.
  Temas Escuro (padrão), Preto, Meia-noite, Claro, Pergaminho e Automático; tamanho do texto; animações.
- **Tema = outro valor para os mesmos tokens** (`tokens.css`). Nos claros, a mesa, a entrada e o que tem texto sobre
  imagem continuam escuros.
- **Recorte que não corta o arquivo** (`photo_crop`, migração 00028): a imagem fica inteira e cada formato guarda centro
  e zoom, como na 0036. Dá para ajustar depois sem enviar de novo. Herói: vertical (fichas, painel do mestre) e redondo
  (token). Conta: quadrado.
- **Sem formato horizontal:** nenhum lugar mostra o herói deitado (a faixa larga da ficha saiu a pedido do Nathan).
  No Mundo há (ADR 0047).

## Consequências
- Cor nova vai em token e precisa de valor nos temas claros. Texto sobre imagem entra na lista do `tokens.css` e do
  `base.css`.
- Lugar novo que mostra retrato usa `FocusImage` com `cropOf(crop, formato)`. Formato novo é uma chave a mais no JSON.
- Com texto maior, o topo aperta antes (`layout.css`), porque `@media` não acompanha o tamanho da letra.
