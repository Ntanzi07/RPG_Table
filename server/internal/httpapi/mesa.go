package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/compendium"
	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/rules"
)

// Conteúdo da mesa (ADR 0016): o mestre cadastra o que falta no SRD.
// O JSON tem o MESMO formato do SRD (5e-database), então motor de regras,
// criador guiado e telas do compêndio funcionam sem código novo.
// É da campanha em que foi escrito: as outras não veem nem calculam com ele (ADR 0040).

var mesaKinds = map[string]bool{
	"races": true, "subraces": true, "backgrounds": true, "subclasses": true, "equipment": true,
	"magic-items": true, "spells": true, "monsters": true, "feats": true, "conditions": true,
}

type mesaInput struct {
	Kind string         `json:"kind"`
	Name string         `json:"name"`
	Data map[string]any `json:"data"`
}

func (s *Server) handleCreateMesa(w http.ResponseWriter, r *http.Request) {
	var in mesaInput
	if !readJSON(w, r, &in) || !validMesa(w, &in) {
		return
	}
	ctx, camp := r.Context(), currentCampaign(r).ID
	// slug a partir do nome; se já existir na mesa, "-2", "-3"...
	base := slugify(in.Name)
	slug := base
	for i := 2; ; i++ {
		exists, err := s.queries.MesaSlugExists(ctx, sqlc.MesaSlugExistsParams{Kind: in.Kind, Slug: slug, Campaign: camp})
		if err != nil {
			internalError(w, err)
			return
		}
		if !exists {
			break
		}
		slug = fmt.Sprintf("%s-%d", base, i)
	}
	data := s.prepareData(in, slug)
	e, err := s.queries.CreateMesaEntry(ctx, sqlc.CreateMesaEntryParams{
		Kind: in.Kind, Slug: slug, Name: in.Name, Meta: compendium.Meta(in.Kind, data), Data: data, Campaign: camp,
	})
	if err != nil {
		internalError(w, err)
		return
	}
	s.syncCatalog(camp, in.Kind, slug, data)
	// Mesmo slug que um item do SRD? A versão da mesa passa a valer (regra da casa).
	overrides, _ := s.queries.SRDEntryExists(ctx, sqlc.SRDEntryExistsParams{Kind: in.Kind, Slug: slug})
	writeJSON(w, http.StatusCreated, map[string]any{"entry": e, "overridesSrd": overrides})
}

func (s *Server) handleUpdateMesa(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	camp := currentCampaign(r).ID
	cur, err := s.queries.GetMesaEntry(r.Context(), sqlc.GetMesaEntryParams{ID: id, Campaign: camp})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "entrada da mesa não encontrada")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	var in mesaInput
	if !readJSON(w, r, &in) {
		return
	}
	in.Kind = cur.Kind // o tipo não muda; o slug também não (fichas apontam para ele)
	if !validMesa(w, &in) {
		return
	}
	data := s.prepareData(in, cur.Slug)
	e, err := s.queries.UpdateMesaEntry(r.Context(), sqlc.UpdateMesaEntryParams{
		ID: id, Name: in.Name, Meta: compendium.Meta(in.Kind, data), Data: data, Campaign: camp,
	})
	if err != nil {
		internalError(w, err)
		return
	}
	s.syncCatalog(camp, cur.Kind, cur.Slug, data)
	writeJSON(w, http.StatusOK, map[string]any{"entry": e})
}

func (s *Server) handleDeleteMesa(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	camp := currentCampaign(r).ID
	cur, err := s.queries.GetMesaEntry(r.Context(), sqlc.GetMesaEntryParams{ID: id, Campaign: camp})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "entrada da mesa não encontrada")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	if _, err := s.queries.DeleteMesaEntry(r.Context(), sqlc.DeleteMesaEntryParams{ID: id, Campaign: camp}); err != nil {
		internalError(w, err)
		return
	}
	// Tira do cache do motor; se havia versão do SRD por baixo, ela volta a valer.
	s.rulesFor(camp).Delete(cur.Kind, cur.Slug)
	w.WriteHeader(http.StatusNoContent)
}

func validMesa(w http.ResponseWriter, in *mesaInput) bool {
	in.Name = strings.TrimSpace(in.Name)
	switch {
	case !mesaKinds[in.Kind]:
		writeError(w, http.StatusBadRequest, "tipo não suportado para conteúdo da mesa")
	case utf8.RuneCountInString(in.Name) < 1 || utf8.RuneCountInString(in.Name) > 80:
		writeError(w, http.StatusBadRequest, "o nome deve ter de 1 a 80 caracteres")
	case in.Data == nil:
		writeError(w, http.StatusBadRequest, "faltam os dados")
	default:
		return true
	}
	return false
}

// prepareData completa os campos que todo item do SRD tem, para referências
// (url) e telas funcionarem igual.
func (s *Server) prepareData(in mesaInput, slug string) json.RawMessage {
	in.Data["index"] = slug
	in.Data["name"] = in.Name
	in.Data["url"] = "/api/2014/" + in.Kind + "/" + slug
	b, _ := json.Marshal(in.Data)
	return b
}

func (s *Server) syncCatalog(campaign pgtype.UUID, kind, slug string, data json.RawMessage) {
	if rules.Has(kind) {
		s.rulesFor(campaign).Put(kind, slug, data)
	}
}

// slugify: "Mestre de Batalha" → "mestre-de-batalha" (sem acentos).
func slugify(name string) string {
	repl := strings.NewReplacer(
		"á", "a", "à", "a", "â", "a", "ã", "a", "ä", "a", "é", "e", "ê", "e", "è", "e", "ë", "e",
		"í", "i", "ì", "i", "î", "i", "ï", "i", "ó", "o", "ò", "o", "ô", "o", "õ", "o", "ö", "o",
		"ú", "u", "ù", "u", "û", "u", "ü", "u", "ç", "c", "ñ", "n",
	)
	s := repl.Replace(strings.ToLower(name))
	var b strings.Builder
	dash := false
	for _, r := range s {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			dash = false
		} else if !dash && b.Len() > 0 {
			b.WriteByte('-')
			dash = true
		}
	}
	out := strings.TrimSuffix(b.String(), "-")
	if out == "" {
		out = "item"
	}
	return out
}
