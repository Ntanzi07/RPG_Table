# 0019 — Mesa em tempo real (WebSocket)

- **Status:** Aceita
- **Data:** 2026-11-29
- **Substitui:** o polling de 2 s da ADR 0018

## Contexto
A `/mesa` (monitor) perguntava ao servidor a cada 2 s se algo mudou: até 2 s de atraso e
requisições inúteis o tempo todo. Tokens (Parte 11) e névoa (12) exigem atualização imediata
e o mestre quer que a mesa "siga" a câmera dele enquanto arrasta.

## Decisões
- **Biblioteca `github.com/coder/websocket`** (sucessora mantida do nhooyr): API com `context`,
  confere a **Origin** por padrão (bloqueia CSWSH: outro site abrindo WS com o cookie do usuário).
  Alternativa descartada: gorilla/websocket (mais antiga, Origin e escrita concorrente na mão).
- **Uma rota** `GET /api/ws?screen=mesa|controle` atrás do `requireUser` — o upgrade é uma
  requisição HTTP normal, então o **cookie de sessão autentica** sem nada novo.
- **Pacote `internal/realtime`** genérico (não sabe de mapas): `Hub` com um `Client` por
  conexão; **cada cliente tem uma fila (channel, 32) e UMA goroutine escritora**. Broadcast só
  enfileira (nunca espera a rede); **fila cheia = cliente desconectado** (Wi-Fi ruim não trava
  os outros). Ping a cada 25 s; limite de leitura 8 KB; `CloseAll` no desligamento
  (`http.Server.Shutdown` não fecha conexões sequestradas).
- **Mandar ESTADO, não eventos**: ao conectar (e a cada mudança) o servidor manda o estado
  completo (`table`). Quem reconecta não precisa "recuperar o que perdeu". Front reconecta
  sozinho com espera crescente (0,5 s → 8 s).
- **REST escreve, WS avisa**: salvar grid, trocar/apagar mapa, câmera pelo botão → REST grava
  no banco e, **depois do commit**, `publishTable()` faz broadcast. Ninguém recebe algo não salvo.
- **Exceção: câmera ao vivo** ("📡 mesa segue minha visão"): o mestre manda `view` pelo WS
  (front limita a ~20/s com "throttle" que sempre envia a última posição). Servidor valida
  (só mestre, só o mapa ativo, números finitos), repassa a todos **menos quem mandou**, guarda
  em memória e **grava no banco com debounce de 1 s** (`realtime.Debouncer`). O snapshot
  sobrepõe a câmera pendente; o REST "esquece" a pendente ao gravar uma mais nova; `Flush`
  no desligamento.
- **Presença**: lista de quem está conectado (ordenada) vai a todos; o controle do mestre
  mostra se a tela da mesa está aberta.
- **Front**: `web/src/api/socket.ts` (`useTableSocket`) não tem estado próprio da mesa — escreve
  no cache do TanStack Query (`['table']`); `useTable()` virou carga inicial sem polling.

## Protocolo (JSON, campo `type`)
servidor → cliente: `hello {you}`, `table {map|null}`, `view {mapId, view}`, `presence {online}`.
cliente → servidor: `view {mapId, view}` (só mestre; o resto é ignorado em silêncio).

## Consequências
- Mesa atualiza em ~50 ms (antes até 2 s). Nenhuma requisição enquanto nada muda.
- Estado em memória = uma instância só da API (ok para a mesa da família; ADR 0005).
- Usuário apagado/deslogado continua conectado até reconectar (aceitável aqui).
- Partes 11–12 reutilizam o hub: tokens e névoa viram novos `type`, com filtro por papel
  (`Broadcast(v, filtro)`) para o mestre ver o que a mesa não vê.

## Bugs encontrados
- **StrictMode (dev)**: o efeito monta/desmonta/monta; o `onclose` atrasado do 1º socket
  zerava a referência do 2º → mestre sem socket. Correção: só limpar se `ws.current === sock`.
- Teste: o `check()` do Playwright rolava a página e o mapa saía da tela (não era bug do app).
