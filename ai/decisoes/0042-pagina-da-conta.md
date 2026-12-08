# 0042 — Página da conta

- **Status:** Aceita
- **Data:** 2026-12-07

## Contexto
`/conta` só tinha e-mail, senha e Google. Nathan quer ver ali quem é a pessoa: nome, foto, papel, fichas e campanhas.

## Decisão
- **Um nome só:** o nome de usuário, que agora dá para trocar (`PUT /api/me/name`). Serve para entrar, para o mestre
  adicionar a pessoa e para assinar as fichas. Não pede a senha: trocar o nome não dá acesso a ninguém.
- **Foto da pessoa** (`users.photo`, `POST/DELETE /api/me/photo`), separada do retrato do personagem. Aparece na conta, no
  topo do site e nos participantes da campanha. Sem foto, a inicial do nome. Cantos de 4px, como no DESIGN.md.
- **Papel:** admin é do site; mestre e jogador são por campanha (ADR 0039), então a página conta quantas de cada.

## Consequências
- Quem troca o nome passa a entrar com o novo; o antigo fica livre para outra conta.
- Trocar ou tirar a foto, ou apagar a conta, apaga o arquivo.
