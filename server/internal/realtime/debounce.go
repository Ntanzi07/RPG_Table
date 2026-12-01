package realtime

import (
	"sync"
	"time"
)

// Debouncer adia uma ação até as chamadas pararem por um tempo.
// Uso: a câmera do mestre muda ~20x por segundo; gravar no banco a cada
// mudança seria desperdício. Com debounce de 1 s, grava UMA vez quando
// ele para de mexer. Cada chave (ex.: id do mapa) tem seu próprio timer.
type Debouncer struct {
	mu      sync.Mutex
	delay   time.Duration
	pending map[string]*pendingCall
}

type pendingCall struct {
	timer *time.Timer
	fn    func()
}

func NewDebouncer(delay time.Duration) *Debouncer {
	return &Debouncer{delay: delay, pending: map[string]*pendingCall{}}
}

// Do agenda fn para daqui a delay, substituindo o que estava agendado para key.
func (d *Debouncer) Do(key string, fn func()) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if p, ok := d.pending[key]; ok {
		p.timer.Stop()
	}
	p := &pendingCall{fn: fn}
	p.timer = time.AfterFunc(d.delay, func() {
		d.mu.Lock()
		if d.pending[key] != p { // foi substituído nesse meio-tempo
			d.mu.Unlock()
			return
		}
		delete(d.pending, key)
		d.mu.Unlock()
		fn()
	})
	d.pending[key] = p
}

// Flush roda agora tudo o que está pendente (ao desligar o servidor,
// para não perder a última câmera).
func (d *Debouncer) Flush() {
	d.mu.Lock()
	calls := make([]func(), 0, len(d.pending))
	for k, p := range d.pending {
		if p.timer.Stop() {
			calls = append(calls, p.fn)
		}
		delete(d.pending, k)
	}
	d.mu.Unlock()
	for _, fn := range calls {
		fn()
	}
}
