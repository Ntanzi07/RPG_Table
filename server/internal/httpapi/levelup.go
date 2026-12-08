package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/rules"
)

// POST /api/characters/{id}/level-up — só o mestre da campanha do herói (painel da sessão).
// Corpo opcional {"class": "wizard"} (multiclasse; vazio = a primeira classe).
// +1 nível na hora; PV máximos sobem pelo motor. Se o herói estava ferido, os PV
// atuais sobem o mesmo tanto que o máximo (PV cheios continuam cheios: são nil).
// Deixa um aviso na sessão para a ficha do jogador mostrar o que escolher.
func (s *Server) handleLevelUp(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	if !c.master {
		writeError(w, http.StatusForbidden, "apenas o mestre da campanha")
		return
	}
	var body struct {
		Class string `json:"class"`
	}
	if r.ContentLength != 0 && !readJSON(w, r, &body) {
		return
	}
	in := rowToInput(c.GetCharacterRow)

	err := s.inTx(r.Context(), func(q *sqlc.Queries) error {
		row, err := q.LockCharacterLevel(r.Context(), c.ID)
		if err != nil {
			return err
		}
		_ = json.Unmarshal(row.Classes, &in.Classes) // a versão travada vale
		before := s.rulesFor(c.CampaignID).Compute(in.Sheet).HPMax
		classes, total, err := rules.LevelUp(in.Classes, body.Class)
		if err != nil {
			return err
		}
		in.Classes = classes
		after := s.rulesFor(c.CampaignID).Compute(in.Sheet).HPMax

		hp := row.HpCurrent
		if hp.Valid {
			hp = pgtype.Int4{Int32: hp.Int32 + int32(max(0, after-before)), Valid: true}
		}
		se := parseSession(row.Session)
		cls := body.Class
		if cls == "" {
			cls = classes[0].Class
		}
		from := total - 1
		if se.LevelUp != nil { // subiu de novo antes do jogador ler: guarda de onde começou
			from = se.LevelUp.From
		}
		se.LevelUp = &rules.LevelUpNote{Class: cls, From: from, To: total}
		rawSession, _ := json.Marshal(se)
		rawClasses, _ := json.Marshal(classes)
		return q.SetCharacterLevel(r.Context(), sqlc.SetCharacterLevelParams{
			ID: c.ID, Classes: rawClasses, HpCurrent: hp, Session: rawSession,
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
	s.publishTable(r.Context(), c.CampaignID) // o token na mesa mostra o nível/PV novos
	s.publishHero(c.GetCharacterRow)
	s.handleGetCharacter(w, r)
}
