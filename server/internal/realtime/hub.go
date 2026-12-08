// Package realtime é o "hub" de WebSocket (ADR 0019): guarda quem está
// conectado e entrega mensagens. Não sabe nada de mapas nem de D&D — quem
// decide O QUE mandar é o httpapi; aqui só se resolve COMO mandar.
//
// Modelo de concorrência (o clássico em Go):
//   - cada cliente tem uma fila (channel com buffer) e UMA goroutine escritora,
//     a única que escreve na conexão;
//   - quem quer mandar algo só coloca na fila — nunca espera a rede;
//   - se a fila de alguém encher (Wi-Fi ruim, aba congelada), esse cliente é
//     desconectado em vez de travar todo mundo. Ele reconecta e recebe o estado
//     completo de novo ("mandar estado, não eventos").
package realtime

import (
	"context"
	"encoding/json"
	"log"
	"sort"
	"sync"
	"time"

	"github.com/coder/websocket"
)

const (
	sendQueue    = 32               // mensagens pendentes por cliente antes de desistir dele
	writeTimeout = 5 * time.Second  // uma escrita mais lenta que isso = conexão morta
	pingEvery    = 25 * time.Second // mantém a conexão viva (proxies/NAT derrubam conexões quietas)
	readLimit    = 8 << 10          // 8 KB: as mensagens do cliente são pequenas
)

// Info identifica o cliente para o resto do app (presença, permissões).
type Info struct {
	UserID   string `json:"userId"`
	Username string `json:"username"`
	Master   bool   `json:"master"`
	Screen   string `json:"screen"` // "mesa" (monitor), "controle" (mestre)...
	Room     string `json:"-"`      // a campanha: cada uma é uma mesa separada (ADR 0039)
}

type Client struct {
	Info
	conn   *websocket.Conn
	send   chan []byte
	cancel context.CancelFunc
}

type Hub struct {
	mu      sync.Mutex
	clients map[*Client]struct{}

	// Chamado (fora do lock) sempre que alguém entra ou sai de uma sala — o httpapi usa
	// para mandar a lista de presença.
	OnPresence func(room string)
}

func NewHub() *Hub { return &Hub{clients: map[*Client]struct{}{}} }

// Serve cuida de uma conexão até ela fechar: registra, sobe a escritora e
// fica lendo. onJoin roda já registrado (para mandar o estado inicial);
// onMessage recebe cada mensagem de texto do cliente. Bloqueia.
func (h *Hub) Serve(ctx context.Context, conn *websocket.Conn, info Info,
	onJoin func(*Client), onMessage func(*Client, []byte)) {

	ctx, cancel := context.WithCancel(ctx)
	c := &Client{Info: info, conn: conn, send: make(chan []byte, sendQueue), cancel: cancel}
	conn.SetReadLimit(readLimit)

	h.mu.Lock()
	h.clients[c] = struct{}{}
	h.mu.Unlock()

	defer func() {
		h.mu.Lock()
		delete(h.clients, c)
		h.mu.Unlock()
		cancel()
		conn.CloseNow()
		h.presenceChanged(info.Room)
	}()

	go c.writeLoop(ctx)
	if onJoin != nil {
		onJoin(c) // estado inicial vai antes da presença: chega primeiro na fila
	}
	h.presenceChanged(info.Room)

	for {
		typ, data, err := conn.Read(ctx)
		if err != nil {
			return // fechou, caiu, ou a escritora desistiu (cancel)
		}
		if typ == websocket.MessageText && onMessage != nil {
			onMessage(c, data)
		}
	}
}

// writeLoop é a única goroutine que escreve nesta conexão.
func (c *Client) writeLoop(ctx context.Context) {
	ping := time.NewTicker(pingEvery)
	defer ping.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case msg := <-c.send:
			wctx, cancel := context.WithTimeout(ctx, writeTimeout)
			err := c.conn.Write(wctx, websocket.MessageText, msg)
			cancel()
			if err != nil {
				c.cancel()
				return
			}
		case <-ping.C:
			pctx, cancel := context.WithTimeout(ctx, writeTimeout)
			err := c.conn.Ping(pctx)
			cancel()
			if err != nil {
				c.cancel()
				return
			}
		}
	}
}

// Send enfileira uma mensagem para um cliente. Não bloqueia: fila cheia
// derruba o cliente (ele reconecta e recebe tudo de novo).
func (c *Client) Send(v any) {
	b, err := json.Marshal(v)
	if err != nil {
		log.Printf("realtime: json: %v", err)
		return
	}
	c.enqueue(b)
}

func (c *Client) enqueue(b []byte) {
	select {
	case c.send <- b:
	default:
		log.Printf("realtime: %s não acompanha, desconectando", c.Username)
		c.cancel()
	}
}

// Broadcast manda v para todos os clientes que passarem no filtro
// (nil = todos). Serializa UMA vez, não uma por cliente.
func (h *Hub) Broadcast(v any, to func(*Client) bool) {
	b, err := json.Marshal(v)
	if err != nil {
		log.Printf("realtime: json: %v", err)
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.clients {
		if to == nil || to(c) {
			c.enqueue(b)
		}
	}
}

// Except é um filtro "todos menos este" (quem mandou já sabe o que mandou).
func Except(me *Client) func(*Client) bool {
	return func(c *Client) bool { return c != me }
}

// Kick derruba as conexões que passarem no filtro (nil = todas): quem ainda puder
// entrar reconecta sozinho, já com o papel novo.
func (h *Hub) Kick(who func(*Client) bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.clients {
		if who == nil || who(c) {
			c.cancel()
		}
	}
}

// CloseAll derruba todas as conexões (ao desligar o servidor: o
// http.Server.Shutdown não fecha conexões "sequestradas" pelo WebSocket).
// Os navegadores veem a queda e reconectam quando o servidor voltar.
func (h *Hub) CloseAll() { h.Kick(nil) }

// Online lista quem está conectado numa sala agora, em ordem estável (map em Go
// não tem ordem: sem ordenar, a lista "pularia" a cada atualização).
func (h *Hub) Online(room string) []Info {
	h.mu.Lock()
	out := make([]Info, 0, len(h.clients))
	for c := range h.clients {
		if c.Room == room {
			out = append(out, c.Info)
		}
	}
	h.mu.Unlock()
	sort.Slice(out, func(i, j int) bool {
		if out[i].Username != out[j].Username {
			return out[i].Username < out[j].Username
		}
		return out[i].Screen < out[j].Screen
	})
	return out
}

func (h *Hub) presenceChanged(room string) {
	if h.OnPresence != nil {
		h.OnPresence(room)
	}
}
