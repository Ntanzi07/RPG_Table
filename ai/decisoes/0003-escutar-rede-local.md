# 0003 — Escutar em todas as interfaces (`:8080`)

- **Status:** Aceita
- **Data:** 2026-11-29

## Contexto
Os jogadores acessam pelo Wi-Fi de casa. `localhost:8080` só aceita o próprio PC.

## Decisão
Padrão `-addr :8080`. Ao subir, o servidor imprime os IPs IPv4 da máquina.
Não é necessária VLAN: basta a mesma rede local.

## Consequências
Qualquer aparelho da rede alcança o servidor → por isso existe login.
**Não expor à internet** (sem HTTPS, sem rate limit). No Windows, liberar o
firewall para "Redes privadas".
