package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/fog"
)

// Névoa de guerra (ADR 0021). Uma rota só, com a operação no corpo:
//
//	POST /api/maps/{id}/fog {"op": "enable"|"disable"|"reveal"|"cover"|"reveal-all"|"cover-all", "rect": {c1,r1,c2,r2}}
//
// Ler-modificar-gravar numa transação com SELECT ... FOR UPDATE.

const maxFogCells = 250_000 // grid absurdo (imagem enorme com quadrado de 10 px) não derruba o servidor

func (s *Server) handleFog(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	var in struct {
		Op   string    `json:"op"`
		Rect *fog.Rect `json:"rect"`
	}
	if !readJSON(w, r, &in) {
		return
	}

	var out struct {
		FogEnabled bool   `json:"fogEnabled"`
		Fog        []byte `json:"-"`
	}
	var badReq string
	err := s.inTx(r.Context(), func(q *sqlc.Queries) error {
		m, err := q.GetMapForUpdate(r.Context(), id)
		if err != nil {
			return err
		}
		cols, rows := gridDims(m)
		if (cols+1)*(rows+1) > maxFogCells {
			badReq = "grid pequeno demais para usar névoa neste mapa (aumente o quadrado)"
			return errBadRequest
		}
		set, err := fog.Decode(m.Fog)
		if err != nil {
			return err
		}
		enabled := m.FogEnabled
		all := fog.Rect{C1: -1, R1: -1, C2: cols - 1, R2: rows - 1}

		switch in.Op {
		case "enable":
			enabled = true
		case "disable":
			enabled = false
		case "reveal", "cover":
			if in.Rect == nil {
				badReq = "faltou o retângulo"
				return errBadRequest
			}
			rect, ok := in.Rect.Clip(cols, rows)
			if !ok {
				badReq = "retângulo fora do mapa"
				return errBadRequest
			}
			if in.Op == "reveal" {
				set.Reveal(rect)
			} else {
				set.Cover(rect)
			}
		case "reveal-all":
			set.Reveal(all)
		case "cover-all":
			set.Clear()
		default:
			badReq = "operação de névoa inválida"
			return errBadRequest
		}
		out.FogEnabled, out.Fog = enabled, set.Encode()
		return q.UpdateMapFog(r.Context(), sqlc.UpdateMapFogParams{ID: id, FogEnabled: enabled, Fog: out.Fog})
	})
	switch {
	case errors.Is(err, errBadRequest):
		writeError(w, http.StatusBadRequest, badReq)
		return
	case errors.Is(err, pgx.ErrNoRows):
		writeError(w, http.StatusNotFound, "mapa não encontrado")
		return
	case err != nil:
		internalError(w, err)
		return
	}

	s.live.mu.Lock()
	active := s.live.activeID == id.String()
	s.live.mu.Unlock()
	if active {
		s.publishTable(r.Context())
	}
	writeJSON(w, http.StatusOK, map[string]any{"fogEnabled": out.FogEnabled, "fog": json.RawMessage(out.Fog)})
}

var errBadRequest = errors.New("bad request")
