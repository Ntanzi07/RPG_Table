# 0034 — E-mail na conta e "esqueci a senha"

- **Status:** Aceita (complementa a ADR 0010)
- **Data:** 2026-12-07

## Contexto
Nathan pediu login melhor, com Google, e-mail e "esqueci a senha". O Google só aceita endereço de retorno
com HTTPS e domínio público (nada de IP), e a mesa roda em HTTP no Wi-Fi/NetBird. Entre começar pelo
e-mail ou pelo Google com domínio, Nathan escolheu **e-mail e senha**.

## Decisão
- **E-mail opcional** na conta (`users.email`, único sem diferenciar maiúsculas). No cadastro ou em
  `/conta`; trocar pede a senha atual. Entra-se com **nome ou e-mail**; nome novo não pode ter `@`.
- **Código de 8 dígitos, não link.** Link precisaria de um endereço fixo (Wi-Fi e NetBird têm endereços
  diferentes) e montá-lo a partir do pedido permitiria forjar um link falso.
- Proteções: vale 15 minutos, 5 tentativas (contadas no banco antes de conferir), uso único, um código por
  minuto por pessoa, guardado com bcrypt. A resposta não revela quem tem conta. Trocar a senha sai de
  todos os aparelhos; trocar o e-mail cancela o código pendente.
- **Envio:** SMTP pela biblioteca padrão (`internal/mail`), configurado no `.env` (`SMTP_*`). Sem
  `SMTP_HOST` fica desligado, e a tela manda falar com o admin, que continua podendo resetar senhas.
  `/admin` mostra se está ligado e envia um teste.

## Consequências
- O e-mail **não é confirmado** ao cadastrar. Antes de ligar contas ao Google pelo e-mail, é preciso
  confirmar o endereço, senão alguém poderia cadastrar o e-mail de outra pessoa e receber a conta dela.
- Login com Google: feito depois, por código e sem domínio (ADR 0035).
