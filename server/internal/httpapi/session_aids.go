package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/realtime"
)

// Auxílios do mestre na sessão (ADR 0048): congelar a mesa e o bloco de notas.

// seesAll: só as telas de trabalho do mestre recebem tudo. A tela da mesa (a TV) vê o
// que os jogadores veem, mesmo aberta com a conta do mestre.
func seesAll(master bool, screen string) bool { return master && screen != "mesa" }

func clientSeesAll(c *realtime.Client) bool { return seesAll(c.Master, c.Screen) }

// frozenState é a foto guardada da mesa: já filtrada para os jogadores, sai como entrou.
type frozenState struct {
	Map    json.RawMessage `json:"map"`
	Tokens json.RawMessage `json:"tokens"`
	Scene  json.RawMessage `json:"scene"`
}

// isFrozen: a mesa desta campanha está parada para os jogadores?
func (l *liveTable) isFrozen(room string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.frozen[room]
}

func (l *liveTable) setFrozen(room string, on bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.frozen[room] = on
}

// PUT /api/table/frozen {"frozen": true|false} — true guarda o que os jogadores veem
// agora e para de mandar mudanças; false solta tudo de uma vez.
func (s *Server) handleFreezeTable(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Frozen bool `json:"frozen"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	camp, ctx := currentCampaign(r).ID, r.Context()
	var snap json.RawMessage
	if in.Frozen {
		t, err := s.tableSnapshot(ctx, camp)
		if err != nil {
			internalError(w, err)
			return
		}
		if t.Map == nil || t.Map.Kind != "battle" {
			writeError(w, http.StatusConflict, "só dá para congelar com um mapa de batalha na mesa")
			return
		}
		if t.Frozen { // dois cliques: a foto boa é a primeira
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if snap, err = json.Marshal(t.forViewer(false)); err != nil {
			internalError(w, err)
			return
		}
	}
	if err := s.queries.SetFrozenTable(ctx, sqlc.SetFrozenTableParams{ID: camp, FrozenTable: snap}); err != nil {
		internalError(w, err)
		return
	}
	s.live.setFrozen(camp.String(), in.Frozen)
	s.publishTable(ctx, camp)
	w.WriteHeader(http.StatusNoContent)
}

const maxSessionNotes = 100_000

// GET /api/session/notes — o bloco de notas do mestre nesta campanha.
func (s *Server) handleGetSessionNotes(w http.ResponseWriter, r *http.Request) {
	text, err := s.queries.GetSessionNotes(r.Context(), currentCampaign(r).ID)
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"text": text})
}

// PUT /api/session/notes {"text": "..."}
func (s *Server) handleSetSessionNotes(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Text string `json:"text"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	if utf8.RuneCountInString(in.Text) > maxSessionNotes {
		writeError(w, http.StatusBadRequest, "notas longas demais")
		return
	}
	if err := s.queries.SetSessionNotes(r.Context(), sqlc.SetSessionNotesParams{ID: currentCampaign(r).ID, SessionNotes: in.Text}); err != nil {
		internalError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// GET /api/session/places?map=…&scene=… — as notas secretas do que está no palco: os
// lugares do Mundo ligados ao mapa, ou o próprio cenário.
func (s *Server) handleSessionPlaces(w http.ResponseWriter, r *http.Request) {
	mapID, err1 := optionalUUID(r.URL.Query().Get("map"))
	sceneID, err2 := optionalUUID(r.URL.Query().Get("scene"))
	if err1 != nil || err2 != nil {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	rows, err := s.queries.ListStagePlaces(r.Context(), sqlc.ListStagePlacesParams{
		CampaignID: currentCampaign(r).ID, MapID: mapID, SceneID: sceneID,
	})
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

func optionalUUID(v string) (pgtype.UUID, error) {
	if v == "" {
		return pgtype.UUID{}, nil
	}
	id, ok := parseUUID(v)
	if !ok {
		return id, errors.New("id inválido")
	}
	return id, nil
}
