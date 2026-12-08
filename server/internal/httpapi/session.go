package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/rules"
)

// PATCH /api/characters/{id}/session — painel de sessão (D4c).
// Corpo: rules.SessionOp (um campo por vez: {"damage":7}, {"rest":"long"}, ...).
// Só dono e mestre. A linha é travada (FOR UPDATE) para dano/cura de duas
// telas ao mesmo tempo não se perderem. Responde com a ficha completa (igual ao GET).
func (s *Server) handleCharacterSession(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	if !c.canEdit {
		writeError(w, http.StatusForbidden, "só o dono da ficha ou o mestre podem mexer na sessão")
		return
	}
	var op rules.SessionOp
	if !readJSON(w, r, &op) {
		return
	}
	in := rowToInput(c.GetCharacterRow)
	lim := rules.LimitsFor(s.rulesFor(c.CampaignID).Compute(in.Sheet), in.Classes)

	err := s.inTx(r.Context(), func(q *sqlc.Queries) error {
		row, err := q.LockCharacterSession(r.Context(), c.ID)
		if err != nil {
			return err
		}
		st := rules.SessionState{HPTemp: int(row.HpTemp), Session: parseSession(row.Session)}
		if row.HpCurrent.Valid {
			v := int(row.HpCurrent.Int32)
			st.HPCurrent = &v
		}
		next, err := rules.ApplySession(st, op, lim)
		if err != nil {
			return err
		}
		raw, _ := json.Marshal(next.Session)
		hp := pgtype.Int4{}
		if next.HPCurrent != nil {
			hp = pgtype.Int4{Int32: int32(*next.HPCurrent), Valid: true}
		}
		return q.SetCharacterSession(r.Context(), sqlc.SetCharacterSessionParams{
			ID: c.ID, HpCurrent: hp, HpTemp: int32(next.HPTemp), Session: raw,
		})
	})
	var bad rules.SessionError
	if errors.As(err, &bad) {
		writeError(w, http.StatusBadRequest, bad.Msg)
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.publishHero(c.GetCharacterRow) // tela de jogo e fichas abertas atualizam ao vivo
	s.handleGetCharacter(w, r)       // devolve a ficha atualizada
}

// parseSession: JSONB → Session, com listas/mapas nunca nulos (o front não precisa checar).
func parseSession(raw []byte) rules.Session {
	var se rules.Session
	_ = json.Unmarshal(raw, &se)
	if se.Conditions == nil {
		se.Conditions = []string{}
	}
	if se.SlotsUsed == nil {
		se.SlotsUsed = map[string]int{}
	}
	return se
}
