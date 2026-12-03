# 0022 — PWA e QR code

- **Status:** Aceita
- **Data:** 2026-11-30

## Contexto
Os jogadores entram pelo celular na rede de casa: `http://192.168.x.x`. PWA "completo" (service
worker + "Instalar app" do Chrome) exige **contexto seguro** (https ou localhost).

## Decisões
- **Funcionar ao máximo em http, sem HTTPS por enquanto.** iPhone: "Adicionar à Tela de Início"
  com `apple-mobile-web-app-capable` abre em tela cheia mesmo em http. Android: vira atalho.
  O service worker está pronto e só "acorda" em https/localhost. Descartados: certificado
  próprio (mkcert/Caddy — cada celular precisa confiar no certificado ou ver aviso vermelho) e
  domínio real com DNS apontando para IP da LAN (depende de internet). Ficam como ideia.
- **Manifest** (`web/public/manifest.webmanifest`): `standalone`, ícones 192/512 + maskable
  (desenho d20 no miolo, zona segura) + `apple-touch-icon` 180 (sem transparência) + favicon SVG
  — gerados pelo mesmo desenho (script em Python/PIL, só na criação).
- **Service worker à mão** (`web/public/sw.js`, ~40 linhas, sem plugin): `/assets/*` cache
  primeiro (hash no nome); navegação rede primeiro com fallback para o último `index.html`;
  `/api`, `/uploads` e WS nunca passam pelo cache. `skipWaiting` + `clients.claim` + limpeza
  de caches antigos por versão (`rpgtable-v1`). Registrado só em produção
  (`registerServiceWorker` em `lib/pwa.ts`). nginx: `sw.js` e manifest com `no-cache`.
- **Instalar**: captura `beforeinstallprompt` (Chrome) num store externo
  (`useSyncExternalStore`); `InstallCard` mostra botão, ou instrução para iPhone/Android.
- **QR no front** (`qrcode`, SVG — nítido no monitor). Endereço (`lib/invite.ts`), em ordem:
  `PUBLIC_URL` (se não for localhost) → `location.origin` (se a tela não foi aberta por
  localhost) → `lanIps` do `/api/health` + porta atual (modo dev). Nada serve → aviso com o
  que pôr no `.env`. `/api/health` ganhou `lanIps` (IPv4 privados, sem interfaces virtuais
  docker/br-/veth/VPN) e `inContainer` (`/.dockerenv`: no Docker o IP visto é o do container).
- **Onde aparece**: tela de espera da mesa (grande), tecla **Q** na mesa com mapa (canto),
  página `/convidar` (mostrar no seu celular para o próximo), atalho na página inicial.

## Testado
Build de produção + `vite preview`: em localhost o SW controla a página, o Chrome não aponta
erro de instalabilidade (só "in-incognito" do teste) e o app abre offline; pelo IP: sem SW,
`not-from-secure-origin` (confirma o contexto). QR lido com OpenCV: IP da página, depois
`PUBLIC_URL` com precedência; tecla Q mostra/esconde.
