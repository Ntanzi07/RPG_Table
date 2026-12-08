# 0047 — Imagem do Mundo deitada ou em pé

- **Status:** Aceita (substitui o editor e a regra por tipo da 0036)
- **Data:** 2026-12-08

## Contexto
Na 0036, o tipo decidia a página: personagem com retrato, o resto com banner. Uma imagem larga de personagem ficava mal no
retrato, e lugar ou facção não podia ter imagem em pé. O Nathan pediu o recorte da 0046 também aqui.

## Decisão
- **O formato escolhido decide a página** (`image_layout`), em qualquer tipo: deitado = banner no alto; em pé = retrato ao
  lado do texto. Imagem nova já vem com o formato sugerido pela proporção dela.
- **Mesma janela de recorte** (`PhotoEditor`, `kind="world"`), com um recorte para a página e outro para o cartão.
- **`image_crop` (jsonb)** com `wide` (3:1), `tall` (4:5) e `card` (3:2), no lugar de `image_x`, `image_y` e `image_zoom`
  (migração 00029, que leva os valores antigos).

## Consequências
- Entrada antiga não muda de cara: personagem sem recorte `tall` mostra a imagem inteira até alguém ajustar.
- Cartões continuam deitados nas listas, para a grade ficar alinhada.
- No celular o banner fica mais alto que a moldura; o centro escolhido continua no meio.
- `FocusPicker` (clicar no centro) ficou só para o fundo da tela de entrada.
