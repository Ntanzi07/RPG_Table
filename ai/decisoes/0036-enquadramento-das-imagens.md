# 0036 — Enquadramento das imagens do Mundo

- **Status:** Aceita (complementa as ADRs 0023 e 0029; editor e regra por tipo substituídos pela 0047)
- **Data:** 2026-12-07

## Contexto
As imagens do mundo eram cortadas sempre pelo meio. No banner largo de um personagem, a cabeça sumia.

## Decisão
- **Personagem com imagem:** a página mostra o retrato inteiro à esquerda e os textos à direita (no celular,
  um embaixo do outro). Os outros tipos continuam com o banner.
- **Centro e zoom guardados, arquivo intacto:** `image_x`, `image_y` (% da imagem) e `image_zoom` (100 a 300).
  Cortar o arquivo não serviria, porque cada lugar corta numa proporção diferente.
- **`FocusImage`** põe o ponto no meio da moldura sem deixar borda vazia. Só `object-position` não basta: ele
  alinha o ponto à mesma porcentagem da moldura, não ao centro.
- **Editor:** clicar, arrastar a bolinha ou usar as setas, com zoom. As prévias usam o cartão de verdade, porque
  o texto cobre parte da imagem. A imagem agora é enviada no "Salvar", também ao criar a entrada.

## Consequências
- Personagens que já existiam começam com o centro em 35% da altura (o rosto costuma ficar no alto).
- Vale nos banners, cartões e cenários do painel do mestre. A tela da mesa mostra a imagem inteira.
