# 0027 — Estado de sessão da ficha (painel "Na mesa")

- **Status:** Aceita
- **Data:** 2026-12-01

## Contexto
Durante o jogo, mudar PV exigia "Editar" (formulário inteiro, PUT da ficha toda). Faltavam testes
contra a morte, condições, exaustão, inspiração e marcação de espaços de magia/dados de vida gastos.
Jogador e mestre podem mexer na mesma ficha ao mesmo tempo.

## Opções consideradas
- **Colunas novas para cada campo:** tipado no banco, mas uma migração a cada ideia nova.
- **JSONB `session` + colunas de PV existentes** (escolhida): evolui sem migração; PV continua nas
  colunas que o resto do app (formulário, motor) já usa.
- **Mandar a ficha inteira no PUT a cada clique:** simples, mas duas telas se sobrescrevem.

## Decisão
- Migração `00012`: `characters.session jsonb` (`deathSaves`, `conditions`, `exhaustion`,
  `inspiration`, `slotsUsed`, `hitDiceUsed`). `hp_current`/`hp_temp` continuam colunas.
- Regras puras em `rules/session.go` (`ApplySession`), com testes: PV temporário absorve primeiro;
  dano caído = 1 falha; cura a partir de 0 zera os testes; descanso longo = PV cheios, temp. 0,
  espaços de volta, metade dos dados de vida (mín. 1), −1 exaustão; descanso curto devolve espaços só
  para bruxo (Magia de Pacto, classe única); validação de limites (espaços, nível, 0–3, 0–6).
- Rota `PATCH /api/characters/{id}/session` (dono/mestre): um campo por pedido, transação com
  `SELECT … FOR UPDATE`, responde a ficha inteira (o front põe direto no cache).
- `GET` da ficha completa ganhou `session`. O PUT da ficha não toca em `session`.

## Consequências
- O formulário "Editar" ainda grava `hpCurrent`/`hpTemp`: se alguém salvar um formulário aberto há
  tempos, sobrescreve o PV da sessão (já era assim). Ideia: tirar PV do formulário.
- Ainda não vai para o tempo real (mestre não vê o PV mudar ao vivo; token sem PV) — ideia anotada.

## Atualização 2026-12-02
- Descanso curto gasta dados de vida: `spendHitDice {count, roll}` — o jogador rola na mesa e manda a
  soma; o servidor soma CON por dado (mínimo 0 de cura), valida dados restantes e a faixa da soma.
- Tela de jogo do mestre (`GET /api/game`) usa a mesma rota de sessão; aviso WebSocket `hero` sincroniza.
