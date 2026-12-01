# 0021 — Névoa de guerra

- **Status:** Aceita
- **Data:** 2026-11-30

## Decisões
- **Por quadrados do grid**, com ferramenta de **retângulo** (revelar/cobrir) + revelar tudo /
  cobrir tudo. Sem pincel livre: salas são retângulos; segue o grid como os tokens.
- **Guarda o REVELADO** (`maps.fog`, migração `00009`) em **faixas por linha**
  `[[linha, colIni, colFim], ...]`; `maps.fog_enabled`. Ligar = tudo coberto.
  Pacote puro `internal/fog` (Set em memória, Encode/Decode ordenado, Reveal/Cover, Clip aos
  limites, `AnyRevealed` para tokens grandes) com testes.
- **Uma rota**: `POST /api/maps/{id}/fog {op, rect?}` (`enable|disable|reveal|cover|reveal-all|
  cover-all`). Ler-modificar-gravar em transação com **`SELECT ... FOR UPDATE`** (dois cliques
  rápidos não se atropelam). Limite de 250 mil quadrados (grid absurdo).
- **Segurança no servidor**: `tableState.forViewer(false)` remove tokens **inteiramente** na
  névoa (um Grande com um quadrado revelado aparece). `drag` para jogadores: alvo na névoa →
  `to: null` (o fantasma some na borda). Pintar de preto no navegador não esconderia nada de
  quem abre as ferramentas do desenvolvedor.
- **Limitação aceita**: a imagem do mapa vai inteira para todos (quem souber a URL vê tudo).
  Esconder exigiria cortar a imagem no servidor — não compensa para a mesa da família.
- **Desenho** (`FogLayer`): um único `Shape` — retângulo do mapa + faixas reveladas com
  `fill('evenodd')` (as faixas viram buracos). Mesa: preto opaco com `shadowBlur` (borda suave);
  mestre: escuro 55%. Camada entre o mapa e os tokens.
- **Controle**: `FogPanel` (ligar, 🔦 revelar, 🌫 cobrir, tudo, "👁 prévia da mesa" que filtra
  os tokens com a MESMA regra do servidor). `MapStage` ganhou `tool` (com ferramenta ativa,
  arrastar desenha em vez de mover o mapa; tokens não arrastam).

## Ideias
- Visão automática pelos tokens (luz/linha de visão) — complexo, fica para depois.
- Pincel quadrado a quadrado; desfazer a última operação.
