package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"math"
	"net/http"
	"sync"
	"time"

	"github.com/coder/websocket"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/fog"
	"rpgtable/internal/realtime"
	"rpgtable/internal/uploads"
)

// Mesa em tempo real (ADR 0019).
//
// Protocolo — JSON com um campo "type":
//
//	servidor → cliente
//	  hello    {you}            ao conectar: quem você é
//	  table    {map, tokens, scene}  ESTADO COMPLETO da mesa (ao conectar e a cada mudança);
//	                            scene = cenário do Mundo (só a imagem; map fica null)
//	                            tokens ocultos só vão para o mestre
//	  view     {mapId, view}    só a câmera (leve; o mestre arrastando o mapa)
//	  drag     {tokenId, to}    "fantasma" de um token sendo arrastado (to null = soltou/cancelou)
//	  presence {online: [...]}  quem está conectado
//	cliente → servidor (só o mestre; o resto é ignorado)
//	  view     {mapId, view}    câmera ao vivo
//	  drag     {tokenId, to}    arraste ao vivo (quem GRAVA a posição é o PATCH /api/tokens/{id})
//
// Regra de ouro: quem ESCREVE no banco continua sendo o REST (salvar grid,
// trocar mapa...). Depois do commit, publishTable() avisa todo mundo. O WS só
// recebe o que é rápido demais para REST: a câmera ao vivo.

type wsIn struct {
	Type    string          `json:"type"`
	MapID   string          `json:"mapId"`
	View    json.RawMessage `json:"view"`
	TokenID string          `json:"tokenId"`
	To      *cell           `json:"to"`
}

type cell struct {
	Col int32 `json:"col"`
	Row int32 `json:"row"`
}

// tableState é o que a mesa mostra. Map e Scene nil = mesa vazia.
type tableState struct {
	Map    *mapOut    `json:"map"`
	Tokens []tokenOut `json:"tokens"`
	Scene  *sceneOut  `json:"scene"` // cenário (ADR 0030): só a imagem de um lugar do Mundo
	fog    *fog.Set   // névoa do mapa (nil = desligada); não vai no JSON
}

// forViewer tira o que este cliente não pode ver. Para quem não é mestre:
// sem tokens ocultos e sem tokens inteiramente dentro da névoa. É no SERVIDOR
// que isso acontece — pintar de preto no navegador não esconde nada de quem
// abre as ferramentas do desenvolvedor.
func (t tableState) forViewer(master bool) tableState {
	if master {
		return t
	}
	vis := make([]tokenOut, 0, len(t.Tokens))
	for _, tk := range t.Tokens {
		if tokenVisible(tk.Hidden, tk.Size, fog.Cell{Col: tk.Col, Row: tk.Row}, t.fog) {
			vis = append(vis, tk)
		}
	}
	t.Tokens = vis
	return t
}

func tokenVisible(hidden bool, size int16, at fog.Cell, f *fog.Set) bool {
	return !hidden && (f == nil || f.AnyRevealed(at, size))
}

type tokenMeta struct {
	hidden bool
	size   int16
}

// sceneOut: o cenário na mesa. Só título e imagem: o texto da entrada (que pode ser
// secreta) nunca vai para a tela da mesa.
type sceneOut struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	ImageURL string `json:"imageUrl"`
}

func tableMsg(t tableState) map[string]any {
	return map[string]any{"type": "table", "map": t.Map, "tokens": t.Tokens, "scene": t.Scene}
}

// liveTable é o estado "quente" em memória: qual mapa está na mesa e as
// câmeras que ainda não foram gravadas no banco (debounce de 1 s).
type liveTable struct {
	mu       sync.Mutex
	activeID string                     // "" = mesa vazia
	views    map[string]json.RawMessage // mapId → câmera ainda não gravada
	tokens   map[string]tokenMeta       // tokens do mapa ativo (para filtrar o "drag")
	fog      *fog.Set                   // névoa do mapa ativo (nil = desligada)
}

const viewSaveDelay = time.Second

// GET /api/ws?screen=mesa|controle — vira WebSocket (precisa estar logado:
// o cookie vai junto no "upgrade", que é uma requisição HTTP normal).
func (s *Server) handleWS(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	// Accept confere a Origin: só aceita conexões vindas de páginas do próprio
	// site (mesmo host). Sem isso, qualquer site aberto no navegador de um
	// usuário poderia abrir um WS com o cookie dele (CSWSH).
	conn, err := websocket.Accept(w, r, nil)
	if err != nil {
		return // Accept já respondeu o erro HTTP
	}
	screen := r.URL.Query().Get("screen")
	if screen != "mesa" && screen != "controle" && screen != "jogo" && screen != "ficha" {
		screen = "app"
	}
	info := realtime.Info{UserID: u.ID.String(), Username: u.Username, Master: u.IsMaster, Screen: screen}

	// O contexto da requisição morre quando o handler retorna — que só
	// acontece quando a conexão fecha. Serve bloqueia até lá.
	s.hub.Serve(r.Context(), conn, info,
		func(c *realtime.Client) {
			c.Send(map[string]any{"type": "hello", "you": info})
			t, err := s.tableSnapshot(r.Context())
			if err != nil {
				log.Printf("ws: snapshot: %v", err)
				return
			}
			c.Send(tableMsg(t.forViewer(info.Master)))
		},
		s.onWSMessage,
	)
}

func (s *Server) onWSMessage(c *realtime.Client, data []byte) {
	var in wsIn
	if json.Unmarshal(data, &in) != nil {
		return // mensagem estranha: ignora em silêncio
	}
	if !c.Master {
		return // só o mestre mexe na mesa pelo WebSocket
	}
	switch in.Type {
	case "drag":
		s.live.mu.Lock()
		meta, known := s.live.tokens[in.TokenID]
		f := s.live.fog
		// Para os jogadores: o fantasma só aparece onde eles podem ver. Arrastou
		// para dentro da névoa → mandamos "to: null" e o fantasma some ali.
		playerTo := in.To
		if in.To != nil && !tokenVisible(meta.hidden, meta.size, fog.Cell{Col: in.To.Col, Row: in.To.Row}, f) {
			playerTo = nil
		}
		s.live.mu.Unlock()
		if !known {
			return // token que não está no mapa da mesa
		}
		msg := func(to *cell) map[string]any { return map[string]any{"type": "drag", "tokenId": in.TokenID, "to": to} }
		s.hub.Broadcast(msg(in.To), func(o *realtime.Client) bool { return o != c && o.Master })
		if !meta.hidden {
			s.hub.Broadcast(msg(playerTo), func(o *realtime.Client) bool { return !o.Master })
		}

	case "view":
		v, ok := parseView(in.View)
		if !ok {
			return
		}
		s.live.mu.Lock()
		active := s.live.activeID
		if in.MapID != active || active == "" {
			s.live.mu.Unlock()
			return // câmera de um mapa que não está na mesa: nada a fazer
		}
		s.live.views[in.MapID] = v
		s.live.mu.Unlock()

		s.hub.Broadcast(map[string]any{"type": "view", "mapId": in.MapID, "view": v}, realtime.Except(c))
		mapID := in.MapID
		s.saveViews.Do(mapID, func() { s.flushView(mapID) })
	}
}

// flushView grava a câmera pendente de um mapa (chamado pelo debounce).
func (s *Server) flushView(mapID string) {
	s.live.mu.Lock()
	v, ok := s.live.views[mapID]
	delete(s.live.views, mapID)
	s.live.mu.Unlock()
	if !ok {
		return // o REST já gravou uma câmera mais nova
	}
	id, _ := parseUUID(mapID)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if _, err := s.queries.UpdateMapView(ctx, sqlc.UpdateMapViewParams{ID: id, View: v}); err != nil {
		log.Printf("ws: gravando câmera: %v", err)
	}
}

// forgetLiveView: o REST acabou de gravar uma câmera; a pendente (mais velha) não vale mais.
func (s *Server) forgetLiveView(mapID string) {
	s.live.mu.Lock()
	delete(s.live.views, mapID)
	s.live.mu.Unlock()
}

// tableSnapshot lê o mapa ativo e seus tokens do banco e sobrepõe a câmera ao vivo, se houver.
func (s *Server) tableSnapshot(ctx context.Context) (tableState, error) {
	m, err := s.queries.GetActiveMap(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		s.live.mu.Lock()
		s.live.activeID, s.live.tokens, s.live.fog = "", map[string]tokenMeta{}, nil
		s.live.mu.Unlock()
		out := tableState{Tokens: []tokenOut{}}
		sc, err := s.queries.GetActiveScene(ctx)
		switch {
		case err == nil:
			out.Scene = &sceneOut{ID: sc.ID.String(), Title: sc.Title, ImageURL: uploads.URL(sc.Image)}
		case !errors.Is(err, pgx.ErrNoRows):
			return tableState{}, err
		}
		return out, nil
	}
	if err != nil {
		return tableState{}, err
	}
	tokens, err := s.listTokens(ctx, m.ID)
	if err != nil {
		return tableState{}, err
	}
	metas := make(map[string]tokenMeta, len(tokens))
	for _, t := range tokens {
		metas[t.ID] = tokenMeta{hidden: t.Hidden, size: t.Size}
	}
	var f *fog.Set
	if m.FogEnabled {
		if f, err = fog.Decode(m.Fog); err != nil {
			return tableState{}, err
		}
	}
	id := m.ID.String()
	s.live.mu.Lock()
	s.live.activeID, s.live.tokens, s.live.fog = id, metas, f
	if v, ok := s.live.views[id]; ok {
		m.View = v
	}
	s.live.mu.Unlock()
	out := toMapOut(m)
	return tableState{Map: &out, Tokens: tokens, fog: f}, nil
}

// publishTable manda o estado completo para todos — o mestre recebe tudo,
// os outros sem os tokens ocultos. Chamado pelos handlers REST DEPOIS de
// gravar: assim ninguém recebe algo que não foi salvo.
func (s *Server) publishTable(ctx context.Context) {
	t, err := s.tableSnapshot(ctx)
	if err != nil {
		log.Printf("ws: publicando mesa: %v", err)
		return
	}
	s.hub.Broadcast(tableMsg(t), func(c *realtime.Client) bool { return c.Master })
	s.hub.Broadcast(tableMsg(t.forViewer(false)), func(c *realtime.Client) bool { return !c.Master })
}

// publishHero avisa que a ficha/sessão de um herói mudou. Vai só o id: cada tela
// busca de novo pelo REST, que aplica as permissões (o resumo público para quem
// não é dono nem mestre). Chamado DEPOIS de gravar.
func (s *Server) publishHero(id pgtype.UUID) {
	s.hub.Broadcast(map[string]any{"type": "hero", "characterId": id}, nil)
}

func (s *Server) publishPresence() {
	s.hub.Broadcast(map[string]any{"type": "presence", "online": s.hub.Online()}, nil)
}

// Shutdown: grava câmeras pendentes e derruba os WebSockets.
func (s *Server) Shutdown() {
	s.saveViews.Flush()
	s.hub.CloseAll()
}

// parseView valida {cx, cy, zoom} e devolve o JSON normalizado.
// zoom 0 = "mapa inteiro" (cada tela calcula o seu).
func parseView(raw json.RawMessage) (json.RawMessage, bool) {
	var v struct {
		CX   float64 `json:"cx"`
		CY   float64 `json:"cy"`
		Zoom float64 `json:"zoom"`
	}
	if json.Unmarshal(raw, &v) != nil {
		return nil, false
	}
	bad := func(f float64) bool { return math.IsNaN(f) || math.IsInf(f, 0) }
	if bad(v.CX) || bad(v.CY) || bad(v.Zoom) || (v.Zoom != 0 && (v.Zoom < 0.02 || v.Zoom > 20)) {
		return nil, false
	}
	b, _ := json.Marshal(v)
	return b, true
}
