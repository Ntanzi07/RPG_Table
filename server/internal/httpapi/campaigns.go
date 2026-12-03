package httpapi

import (
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
)

// Campanhas (ADR 0028). Mundo e mapas da API são sempre os da campanha ATIVA
// (active_campaign() no SQL); aqui o mestre cria, renomeia, apaga e troca a ativa.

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

// GET /api/campaigns — todos veem (o jogador sabe em que campanha está).
func (s *Server) handleListCampaigns(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListCampaigns(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

// POST /api/campaigns (mestre)
func (s *Server) handleCreateCampaign(w http.ResponseWriter, r *http.Request) {
	in, ok := readCampaign(w, r)
	if !ok {
		return
	}
	c, err := s.queries.CreateCampaign(r.Context(), sqlc.CreateCampaignParams{Name: in.Name, Summary: in.Summary})
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, c)
}

// PUT /api/campaigns/{id} (mestre)
func (s *Server) handleUpdateCampaign(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	in, ok := readCampaign(w, r)
	if !ok {
		return
	}
	n, err := s.queries.UpdateCampaign(r.Context(), sqlc.UpdateCampaignParams{ID: id, Name: in.Name, Summary: in.Summary})
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "campanha não encontrada")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /api/campaigns/{id} (mestre): só vazia de mundo e mapas, e não a ativa.
// As fichas que estavam nela ficam "fora de campanha".
func (s *Server) handleDeleteCampaign(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	n, err := s.queries.DeleteCampaign(r.Context(), id)
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23503" { // foreign_key_violation: ainda tem mundo/mapas
		writeError(w, http.StatusConflict, "a campanha ainda tem entradas do mundo ou mapas — apague ou mova antes")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusConflict, "não dá para apagar a campanha ativa (ou ela não existe)")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// PUT /api/campaigns/active {"id": "..."} (mestre): troca a campanha da mesa.
func (s *Server) handleSetActiveCampaign(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ID string `json:"id"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	id, ok := parseUUID(in.ID)
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	err := s.queries.SetActiveCampaign(r.Context(), id)
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23503" {
		writeError(w, http.StatusNotFound, "campanha não encontrada")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.publishTable(r.Context()) // a mesa pode ter perdido o mapa ativo
	w.WriteHeader(http.StatusNoContent)
}

// PUT /api/characters/{id}/campaign {"campaignId": "..." | null} — dono ou mestre.
func (s *Server) handleCharacterCampaign(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	if !s.canEdit(currentUser(r), c.OwnerID) {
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
	}
	_, err := s.queries.SetCharacterCampaign(r.Context(), sqlc.SetCharacterCampaignParams{ID: c.ID, CampaignID: camp})
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23503" {
		writeError(w, http.StatusNotFound, "campanha não encontrada")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
