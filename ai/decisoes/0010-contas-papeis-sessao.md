# 0010 — Contas, papéis (admin/mestre/jogador) e sessão

- **Status:** Aceita; o mestre único foi substituído pela ADR 0039
- **Data:** 2026-11-29

## Contexto
As contas servem para cada jogador controlar a própria ficha. O Nathan deixou claro:
**não é para gastar muito com segurança** — rede local, entre família.
Ele também quer poder trocar o mestre no futuro e reaproveitar o sistema.

## Decisões

### Senhas: bcrypt (`golang.org/x/crypto/bcrypt`, custo padrão 10)
- Alternativas: argon2id (recomendação atual da OWASP), PBKDF2 (stdlib). Nathan escolheu bcrypt.
- Senha de 4 a 72 bytes (72 = limite do bcrypt).
- Login com usuário inexistente compara contra um hash falso → mesmo tempo de resposta
  e mesma mensagem ("usuário ou senha incorretos").

### Sessão: token opaco em cookie HttpOnly; hash no banco
- 32 bytes aleatórios em base64url no cookie `rpg_session` (HttpOnly, SameSite=Lax,
  sem `Secure` porque não há HTTPS; 30 dias).
- Banco guarda **SHA-256 do token** (`sessions.token_hash`), não o token.
- **JWT rejeitado:** não dá para revogar, e só existe uma API com banco central.
- Logout apaga a linha; reset de senha pelo admin apaga todas as sessões do usuário.

### Cadastro aberto
- `POST /api/register` — qualquer um na rede cria conta de jogador.
- Só funciona depois do setup (`POST /api/setup`, que cria a primeira conta).

### Papéis
| Papel | Quem | Pode |
|---|---|---|
| Admin | Nathan (a conta do setup), único, não pode ser apagado | gerenciar contas, escolher o mestre |
| Mestre | quem estiver mestrando; **no máximo um**; pode não haver nenhum | conteúdo do jogo (mapas, névoa, editar qualquer ficha) |
| Jogador | todos | a própria ficha |

- **Admin não tem poder de mestre.** Se outro usuário mestrar, o Nathan não vê spoilers.
- Troca de mestre (`PUT /api/master`) numa **transação** (`ClearMaster` + `SetMaster`):
  se o alvo não existir, rollback e o mestre anterior continua.
- Unicidade garantida no banco: índices únicos parciais `users_single_admin_idx`
  e `users_single_master_idx`.

## Consequências
- Qualquer pessoa no Wi-Fi pode criar conta; o admin apaga contas indesejadas.
- O papel de admin entrou na migração `00002` (a `00001` já tinha sido aplicada
  no PC do Nathan e não pode ser editada).
- Sem limite de tentativas de login (aceitável na rede local).
