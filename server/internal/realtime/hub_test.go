package realtime

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/coder/websocket"
)

// Servidor de teste: cada conexão entra no hub; "eco" repassa a todos menos quem mandou.
func newTestServer(t *testing.T, h *Hub) string {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		h.Serve(r.Context(), conn, Info{Username: r.URL.Query().Get("u")},
			func(c *Client) { c.Send(map[string]string{"type": "hello"}) },
			func(c *Client, b []byte) {
				h.Broadcast(map[string]string{"type": "echo", "from": c.Username, "msg": string(b)}, Except(c))
			},
		)
	}))
	t.Cleanup(srv.Close)
	return "ws" + strings.TrimPrefix(srv.URL, "http")
}

func dial(t *testing.T, url, user string) *websocket.Conn {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	c, _, err := websocket.Dial(ctx, url+"?u="+user, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.CloseNow() })
	return c
}

func read(t *testing.T, c *websocket.Conn) string {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_, b, err := c.Read(ctx)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestHubBroadcastExceptSender(t *testing.T) {
	h := NewHub()
	url := newTestServer(t, h)
	a, b := dial(t, url, "mestre"), dial(t, url, "mesa")
	read(t, a) // hello
	read(t, b)

	if err := a.Write(context.Background(), websocket.MessageText, []byte("oi")); err != nil {
		t.Fatal(err)
	}
	if got := read(t, b); !strings.Contains(got, `"from":"mestre"`) || !strings.Contains(got, `"msg":"oi"`) {
		t.Fatalf("mesa recebeu %s", got)
	}
	// quem mandou não recebe o próprio eco
	ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	if _, msg, err := a.Read(ctx); err == nil {
		t.Fatalf("remetente recebeu o eco: %s", msg)
	}
}

func TestHubPresence(t *testing.T) {
	h := NewHub()
	var changes atomic.Int32
	h.OnPresence = func(string) { changes.Add(1) }
	url := newTestServer(t, h)

	c := dial(t, url, "bia")
	read(t, c)
	if n := len(h.Online("")); n != 1 {
		t.Fatalf("online = %d, quero 1", n)
	}
	c.Close(websocket.StatusNormalClosure, "")
	deadline := time.Now().Add(2 * time.Second)
	for len(h.Online("")) != 0 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	if n := len(h.Online("")); n != 0 {
		t.Fatalf("online = %d depois de sair", n)
	}
	if changes.Load() != 2 {
		t.Fatalf("OnPresence chamado %d vezes, quero 2 (entrou, saiu)", changes.Load())
	}
}

// Cliente que não lê nada não pode travar o broadcast para os outros.
func TestHubSlowClientDropped(t *testing.T) {
	h := NewHub()
	url := newTestServer(t, h)
	slow := dial(t, url, "lento") // nunca lê
	_ = slow
	fast := dial(t, url, "rapido")
	read(t, fast)

	// o rápido lê tudo o tempo todo, numa goroutine só
	go func() {
		for {
			if _, _, err := fast.Read(context.Background()); err != nil {
				return
			}
		}
	}()

	big := strings.Repeat("x", 64<<10) // 64 KB × muitas = enche o buffer TCP e a fila
	done := make(chan struct{})
	go func() {
		for range 500 {
			h.Broadcast(map[string]string{"type": "spam", "p": big}, nil)
		}
		close(done)
	}()
	select {
	case <-done: // Broadcast nunca bloqueou
	case <-time.After(3 * time.Second):
		t.Fatal("Broadcast travou por causa do cliente lento")
	}
	deadline := time.Now().Add(3 * time.Second)
	for len(h.Online("")) > 1 && time.Now().Before(deadline) {
		time.Sleep(20 * time.Millisecond)
	}
	for _, i := range h.Online("") {
		if i.Username == "lento" {
			t.Fatal("cliente lento continua conectado")
		}
	}
}

func TestDebouncer(t *testing.T) {
	d := NewDebouncer(50 * time.Millisecond)
	var runs, last atomic.Int32
	for i := range 10 {
		d.Do("mapa", func() { runs.Add(1); last.Store(int32(i)) })
		time.Sleep(5 * time.Millisecond)
	}
	time.Sleep(150 * time.Millisecond)
	if runs.Load() != 1 || last.Load() != 9 {
		t.Fatalf("runs=%d last=%d, quero 1 execução com o último valor (9)", runs.Load(), last.Load())
	}
	d.Do("mapa", func() { runs.Add(1) })
	d.Flush()
	if runs.Load() != 2 {
		t.Fatal("Flush não executou o pendente")
	}
}
