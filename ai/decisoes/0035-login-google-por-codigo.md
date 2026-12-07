# 0035 — Login com Google por código

- **Status:** Aceita (complementa as ADRs 0010 e 0034)
- **Data:** 2026-12-07

## Contexto
O botão comum do Google exige domínio público com HTTPS. A mesa roda em HTTP, por IP (Wi-Fi/NetBird).

## Opções consideradas (escolha do Nathan)
- **Login por código** (escolhida): o fluxo das TVs (*device flow*). Sem endereço de retorno, então funciona
  como está. Custa dois toques a mais ao entrar; a sessão dura 30 dias.
- Um clique, com domínio e certificado no notebook.

## Decisão
- `internal/google` fala com o Google; `httpapi/google.go` guarda os pedidos em memória (no máximo 200; somem
  ao reiniciar). O navegador recebe o código e um id secreto; o `device_code` fica no servidor.
- A conta é reconhecida pelo `sub` do Google (`users.google_sub`), não pelo e-mail.
- **Não liga sozinho pelo e-mail**: o e-mail das contas não é confirmado, e alguém poderia cadastrar o de outra
  pessoa antes. Na primeira vez, a pessoa cria uma conta ou entra uma vez com a senha da que já tem.
- Em `/conta`: ligar (pede a senha) e desligar (só com senha criada). Conta criada pelo Google começa sem
  senha (`password_hash = ''`); ela pode criar uma em `/conta`.
- Configuração: `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no `.env`, cliente do tipo "TVs and Limited Input
  devices". Sem isso, o botão não aparece.

## Consequências
- Risco próprio desse fluxo: digitar no Google um código mandado por outra pessoa dá a ela acesso à conta
  daqui. A tela avisa.
- Se um dia houver domínio com HTTPS, dá para trocar pelo botão comum; `google_sub` continua valendo se o
  cliente novo ficar no mesmo projeto do Google.
