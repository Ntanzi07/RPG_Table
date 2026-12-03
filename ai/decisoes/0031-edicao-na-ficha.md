# 0031 — Edição direto na ficha (caderno do jogador)

- **Status:** Aceita
- **Data:** 2026-12-03

## Contexto
Com o formulário avançado apagado (ADR 0030), inventário, moedas, nome, história e notas ficaram sem
tela de edição. Nathan aceitou fazer a edição direto nas abas da ficha. O risco novo: o mestre muda PV,
condições e nível ao vivo pelo painel; um "salvar a ficha inteira" (PUT) feito pelo jogador com dados
abertos há minutos desfaria o dano que o mestre acabou de dar.

## Opções consideradas
- **PUT da ficha inteira** (como o formulário fazia): simples, mas sobrescreve PV/nível/sessão com o que
  estava na tela do jogador.
- **PATCH parcial só com o "caderno"** (escolhida): o servidor só toca nos campos enviados.

## Decisão
- `PATCH /api/characters/{id}` (dono ou mestre): `name`, `alignment`, `inventory`, `currency`, `story`,
  `appearance`, `personality`, `notes` — todos opcionais; ausente = não mexe. Validação em
  `checkNotebook` (com teste): nome 1–60, item com tipo `equipment`/`magic-items`, slug e quantidade
  1–9999, moedas `cp/sp/ep/gp/pp` de 0 a 9.999.999, textos até 20 mil caracteres. Nunca toca em PV,
  classes ou sessão. Avisa pelo WebSocket (e a mesa, se o nome mudou). Devolve a ficha recalculada.
- O **PUT** da ficha inteira (usado pela tela de subir de nível) agora **mantém os PV atuais/temporários
  do banco** — eles são da sessão (`PATCH …/session`, subir de nível).
- Front (`SheetNotebook.tsx`, `usePatchCharacter`):
  - **Inventário e moedas salvam no clique** (coisa de durante o jogo): −/+ quantidade, equipar/guardar
    (a CA recalcula), tirar (com confirmação), buscar e adicionar (repetido soma 1). Moeda salva ao sair
    do campo ou Enter.
  - **Otimista e em fila**: o cache muda dentro do próprio `mutate()` (síncrono), cada mudança parte da
    ficha mais recente do cache (`apply`) e os PATCHes da mesma ficha vão em fila (`scope`), na ordem dos
    cliques — cinco toques seguidos no + somam cinco. Só a última resposta da fila grava no cache.
  - **História**: leitura + "Editar" (nome, alinhamento, história, aparência, personalidade) com
    Salvar/Cancelar. **Notas**: bloco sempre aberto; Salvar/Desfazer aparecem quando muda; rascunho
    sobrevive a mudanças ao vivo de outros campos.
  - Celular: cada item vira um cartão de duas linhas (sem rolar de lado).

## Consequências
- Ainda sem tela: PV máximos manuais (`hpMaxOverride`), bônus de CA manual (`acBonus`), XP e anotação por
  item — existiam no formulário antigo. Entram no PATCH quando houver pedido.
- O PATCH manda a lista inteira de itens; dois aparelhos editando o mesmo inventário ao mesmo tempo
  ainda podem se sobrescrever (o último vence). Aceitável para a mesa da família.
