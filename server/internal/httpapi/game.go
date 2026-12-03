package httpapi

import (
	"net/http"

	"rpgtable/internal/rules"
)

// GET /api/game — tela de jogo do mestre: os heróis da campanha ATIVA, cada um
// no mesmo formato da ficha completa (sheet + computed + session). Com 4–6
// heróis, carregar ficha por ficha é simples e rápido o bastante.
func (s *Server) handleGame(w http.ResponseWriter, r *http.Request) {
	ids, err := s.queries.ListCampaignHeroIDs(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	camp, err := s.queries.GetActiveCampaign(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	me := currentUser(r)
	heroes := make([]characterFull, 0, len(ids))
	for _, id := range ids {
		c, err := s.queries.GetCharacter(r.Context(), id)
		if err != nil {
			internalError(w, err)
			return
		}
		in := rowToInput(c)
		pub := s.publicView(c.ID, c.OwnerID, c.OwnerName, c.Name, c.Photo.String,
			c.Race, c.Subrace, c.Background, in.Classes, s.canEdit(me, c.OwnerID))
		pub.CampaignID, pub.CampaignName = c.CampaignID, c.CampaignName
		heroes = append(heroes, characterFull{pub, in, s.catalog.Compute(in.Sheet), parseSession(c.Session)})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"campaign":   map[string]any{"id": camp.ID, "name": camp.Name},
		"heroes":     heroes,
		"conditions": rules.Conditions,
	})
}
