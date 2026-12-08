package httpapi

import (
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/realtime"
	"rpgtable/internal/uploads"
)

// Campanhas (ADR 0028 e 0039). Cada uma tem um mestre (quem criou), os participantes que
// ele adiciona e a própria mesa. Quem está fora não vê que ela existe.

type campaignInput struct {
	Name    string `json:"name"`
	Summary string `json:"summary"`
}

func readCampaign(w http.ResponseWriter, r *http.Request) (campaignInput, bool) {
	var in campaignInput
	if !readJSON(w, r, &in) {
		return in, false
	}
	in.Name, in.Summary = strings.TrimSpace(in.Name), strings.TrimSpace(in.Summary)
	if n := utf8.RuneCountInString(in.Name); n < 1 || n > 80 {
		writeError(w, http.StatusBadRequest, "o nome da campanha precisa ter de 1 a 80 letras")
		return in, false
	}
	if utf8.RuneCountInString(in.Summary) > 2000 {
		writeError(w, http.StatusBadRequest, "resumo longo demais (máx. 2000)")
		return in, false
	}
	return in, true
}

// GET /api/campaigns — as campanhas em que a pessoa está.
func (s *Server) handleListCampaigns(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListMyCampaigns(r.Context(), currentUser(r).ID)
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

// POST /api/campaigns — qualquer pessoa logada; quem cria é o mestre.
func (s *Server) handleCreateCampaign(w http.ResponseWriter, r *http.Request) {
	in, ok := readCampaign(w, r)
	if !ok {
		return
	}
	c, err := s.queries.CreateCampaign(r.Context(), sqlc.CreateCampaignParams{
		Name: in.Name, Summary: in.Summary, MasterID: currentUser(r).ID,
	})
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id": c.ID})
}

// PUT /api/campaigns/{id} (mestre dela)
func (s *Server) handleUpdateCampaign(w http.ResponseWriter, r *http.Request) {
	in, ok := readCampaign(w, r)
	if !ok {
		return
	}
	if _, err := s.queries.UpdateCampaign(r.Context(), sqlc.UpdateCampaignParams{
		ID: currentCampaign(r).ID, Name: in.Name, Summary: in.Summary,
	}); err != nil {
		internalError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// PUT /api/campaigns/{id}/packages {"packages": ["common", ...]} (mestre dela): os pacotes que
// aparecem no compêndio e no criador (ADR 0040). O SRD vale sempre.
func (s *Server) handleSetPackages(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Packages []string `json:"packages"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	if in.Packages == nil {
		writeError(w, http.StatusBadRequest, "faltam os pacotes")
		return
	}
	if err := s.queries.SetCampaignPackages(r.Context(), sqlc.SetCampaignPackagesParams{ID: currentCampaign(r).ID, Packages: in.Packages}); err != nil {
		internalError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /api/campaigns/{id} (mestre dela): só vazia de mundo, mapas e conteúdo da mesa.
// As fichas que estavam nela ficam "fora de campanha".
func (s *Server) handleDeleteCampaign(w http.ResponseWriter, r *http.Request) {
	id := currentCampaign(r).ID
	_, err := s.queries.DeleteCampaign(r.Context(), id)
	if isForeignKeyViolation(err) {
		writeError(w, http.StatusConflict, "a campanha ainda tem entradas do mundo, mapas ou conteúdo da mesa; apague antes")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.hub.Kick(inCampaign(id.String()))
	w.WriteHeader(http.StatusNoContent)
}

// ---------- participantes ----------

// GET /api/campaigns/{id}/members — o mestre e os jogadores.
func (s *Server) handleListMembers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListCampaignMembers(r.Context(), currentCampaign(r).ID)
	if err != nil {
		internalError(w, err)
		return
	}
	for i := range rows {
		rows[i].Photo = uploads.URL(rows[i].Photo)
	}
	writeJSON(w, http.StatusOK, rows)
}

// POST /api/campaigns/{id}/members {"username": "ana"} (mestre)
func (s *Server) handleAddMember(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	uid, err := s.queries.GetUserIDByUsername(r.Context(), strings.TrimSpace(in.Username))
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "não existe conta com esse nome de usuário")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	if uid == currentUser(r).ID {
		writeError(w, http.StatusBadRequest, "você já é o mestre desta campanha")
		return
	}
	if err := s.queries.AddCampaignMember(r.Context(), sqlc.AddCampaignMemberParams{CampaignID: currentCampaign(r).ID, UserID: uid}); err != nil {
		internalError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /api/campaigns/{id}/members/{user} (mestre): a pessoa sai e leva as fichas dela.
func (s *Server) handleRemoveMember(w http.ResponseWriter, r *http.Request) {
	uid, ok := parseUUID(r.PathValue("user"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	id := currentCampaign(r).ID
	var n int64
	err := s.inTx(r.Context(), func(q *sqlc.Queries) (err error) {
		n, err = q.RemoveCampaignMember(r.Context(), sqlc.RemoveCampaignMemberParams{CampaignID: id, UserID: uid})
		if err != nil || n == 0 {
			return err
		}
		if err = q.ReleaseHeroes(r.Context(), sqlc.ReleaseHeroesParams{CampaignID: id, OwnerID: uid}); err != nil {
			return err
		}
		return q.DeleteStrayTokens(r.Context(), uid)
	})
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "essa pessoa não está na campanha")
		return
	}
	// Quem saiu não pode continuar recebendo a mesa pela conexão aberta.
	room, user := id.String(), uid.String()
	s.hub.Kick(func(c *realtime.Client) bool { return c.Room == room && c.UserID == user })
	s.publishTable(r.Context(), id)
	w.WriteHeader(http.StatusNoContent)
}

// ---------- admin ----------

// GET /api/admin/campaigns — quem mestra cada campanha.
func (s *Server) handleListAllCampaigns(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListAllCampaigns(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

// PUT /api/admin/campaigns/{id}/master {"userId": "..."} — passa a campanha para outra
// pessoa; quem mestrava continua nela como jogador.
func (s *Server) handleSetCampaignMaster(w http.ResponseWriter, r *http.Request) {
	var in struct {
		UserID string `json:"userId"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	id, ok := parseUUID(r.PathValue("id"))
	uid, ok2 := parseUUID(in.UserID)
	if !ok || !ok2 {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	err := s.inTx(r.Context(), func(q *sqlc.Queries) error {
		old, err := q.LockCampaignMaster(r.Context(), id)
		if err != nil || old == uid {
			return err
		}
		if err := q.SetCampaignMaster(r.Context(), sqlc.SetCampaignMasterParams{ID: id, MasterID: uid}); err != nil {
			return err
		}
		if _, err := q.RemoveCampaignMember(r.Context(), sqlc.RemoveCampaignMemberParams{CampaignID: id, UserID: uid}); err != nil || !old.Valid {
			return err
		}
		return q.AddCampaignMember(r.Context(), sqlc.AddCampaignMemberParams{CampaignID: id, UserID: old})
	})
	if errors.Is(err, pgx.ErrNoRows) || isForeignKeyViolation(err) {
		writeError(w, http.StatusNotFound, "campanha ou pessoa não encontrada")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.hub.Kick(inCampaign(id.String())) // todos reconectam, já com o papel certo
	w.WriteHeader(http.StatusNoContent)
}

// PUT /api/characters/{id}/campaign {"campaignId": "..." | null} — dono ou mestre da campanha.
// Só entra em campanha em que o DONO da ficha e quem pede estão.
func (s *Server) handleCharacterCampaign(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	if !c.canEdit {
		writeError(w, http.StatusForbidden, "só o dono da ficha ou o mestre podem mudar a campanha")
		return
	}
	var in struct {
		CampaignID *string `json:"campaignId"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	var camp pgtype.UUID
	if in.CampaignID != nil {
		if camp, ok = parseUUID(*in.CampaignID); !ok {
			writeError(w, http.StatusBadRequest, "id de campanha inválido")
			return
		}
		for _, who := range []pgtype.UUID{currentUser(r).ID, c.OwnerID} {
			if _, member, err := s.campaignRole(r.Context(), camp, who); err != nil {
				internalError(w, err)
				return
			} else if !member {
				writeError(w, http.StatusNotFound, "campanha não encontrada, ou o dono da ficha não participa dela")
				return
			}
		}
	}
	err := s.inTx(r.Context(), func(q *sqlc.Queries) error {
		if _, err := q.SetCharacterCampaign(r.Context(), sqlc.SetCharacterCampaignParams{ID: c.ID, CampaignID: camp}); err != nil {
			return err
		}
		return q.DeleteStrayTokens(r.Context(), c.OwnerID)
	})
	if err != nil {
		internalError(w, err)
		return
	}
	s.publishTable(r.Context(), c.CampaignID) // o token dela saiu da mesa antiga
	s.publishHero(c.GetCharacterRow)
	w.WriteHeader(http.StatusNoContent)
}
