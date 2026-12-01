# Pasta `ai/` — contexto compartilhado entre IAs

Esta pasta existe para que **qualquer IA** (Claude, Copilot, Junie, etc.) que
pegar este projeto continue de onde a anterior parou, sem refazer perguntas
nem contradizer decisões já tomadas.

## Leia nesta ordem

1. `como-trabalhar.md` — como o Nathan (dono do projeto) quer que você trabalhe. **Obrigatório.**
2. `contexto.md` — o que é o projeto, requisitos, stack.
3. `estado.md` — onde paramos, o que vem agora, pendências.
4. `decisoes/` — decisões de arquitetura (ADRs). Não contradiga uma decisão
   `Aceita` sem propor uma nova ADR que a substitua.
5. `sessoes/` — log curto de cada sessão de trabalho (mais recente por último).

## Regras de manutenção (para a IA que estiver trabalhando)

- Ao **tomar uma decisão** de arquitetura: crie `decisoes/NNNN-titulo.md` a partir de
  `decisoes/0000-template.md`. Decisão só vira `Aceita` quando o Nathan aprovar.
- Ao **terminar uma parte**: atualize `estado.md` e o roadmap do `README.md` da raiz.
- Ao **encerrar a sessão**: crie `sessoes/AAAA-MM-DD-assunto.md` com o que foi feito,
  o que ficou pendente e qualquer armadilha encontrada.
- Escreva para outra IA que não viu a conversa: seja específico, cite arquivos.
