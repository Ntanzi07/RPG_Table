# 0007 — Acesso pelo navegador (PWA) + QR code, sem app nativo

- **Status:** Aceita (implementação no fim do roadmap)
- **Data:** 2026-11-29

## Contexto
Os jogadores precisam entrar fácil pelo celular. Surgiu a ideia de um app para baixar via QR code.

## Opções consideradas
- **App nativo (APK/React Native):** Android exige liberar fontes desconhecidas;
  iPhone praticamente impossível sem App Store; um projeto a mais para manter.
- **PWA:** o mesmo React com `manifest.json` + service worker; "Adicionar à tela
  inicial" funciona em Android e iPhone; atualiza sozinho.

## Decisão
Web/PWA. Um **QR code com o `PUBLIC_URL`** aparece na tela da mesa (antes da sessão)
e na área do mestre: escaneou → abriu → (opcional) instalou.

## Consequências
- O front fala com o back **só pela API** (REST + WebSocket) — API-first. Isso mantém
  aberta a porta para um app nativo no futuro, se um dia fizer sentido.
