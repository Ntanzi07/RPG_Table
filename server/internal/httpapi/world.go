package httpapi

import (
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/uploads"
)

// Mundo da campanha (ADR 0023). Mesma regra da névoa: quem não é mestre só
// recebe o que foi revelado — e o que é segredo nem "existe" (404, não 403).

var worldKinds = map[string]bool{"place": true, "faction": true, "npc": true, "event": true, "lore": true}

type worldRef struct {
	Slug     string `json:"slug"`
	Title    string `json:"title"`
	Kind     string `json:"kind"`
	Revealed bool   `json:"revealed"`
}

type worldItem struct {
	worldRef
	ID       string `json:"id"`
	Summary  string `json:"summary"`
	ImageURL string `json:"imageUrl,omitempty"`
	ParentID string `json:"parentId,omitempty"`
}

type worldOut struct {
	worldItem
	Body      string      `json:"body"`
	Ancestors []worldRef  `json:"ancestors"` // da raiz até o pai
	Children  []worldItem `json:"children"`
	Backlinks []worldRef  `json:"backlinks"` // quem cita esta entrada
	// só o mestre (omitempty + só preenchido para ele)
	Master *worldMaster `json:"master,omitempty"`
}

type worldMaster struct {
	Notes         string `json:"notes"`
	MapID         string `json:"mapId,omitempty"`
	MonsterSlug   string `json:"monsterSlug,omitempty"`
	MonsterSource string `json:"monsterSource,omitempty"`
}

func imageURL(t pgtype.Text) string {
	if t.Valid && t.String != "" {
		return uploads.URL(t.String)
	}
	return ""
}

func uuidStr(u pgtype.UUID) string {
	if u.Valid {
		return u.String()
	}
	return ""
}

// GET /api/world?kind=&q=
func (s *Server) handleListWorld(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	rows, err := s.queries.ListWorld(r.Context(), sqlc.ListWorldParams{
		OnlyRevealed: !currentUser(r).IsMaster,
		Kind:         optText(q.Get("kind")),
		Q:            optText(strings.TrimSpace(q.Get("q"))),
	})
	if err != nil {
		internalError(w, err)
		return
	}
	out := make([]worldItem, 0, len(rows))
	for _, e := range rows {
		out = append(out, worldItem{
			worldRef: worldRef{Slug: e.Slug, Title: e.Title, Kind: e.Kind, Revealed: e.Revealed},
			ID:       e.ID.String(), Summary: e.Summary, ImageURL: imageURL(e.Image), ParentID: uuidStr(e.ParentID),
		})
	}
	writeJSON(w, http.StatusOK, out)
}

// GET /api/world/{slug}
func (s *Server) handleGetWorld(w http.ResponseWriter, r *http.Request) {
	e, ok := s.loadWorld(w, r)
	if !ok {
		return
	}
	master := currentUser(r).IsMaster
	ctx := r.Context()

	out := worldOut{
		worldItem: worldItem{
			worldRef: worldRef{Slug: e.Slug, Title: e.Title, Kind: e.Kind, Revealed: e.Revealed},
			ID:       e.ID.String(), Summary: e.Summary, ImageURL: imageURL(e.Image), ParentID: uuidStr(e.ParentID),
		},
		Body: e.Body, Ancestors: []worldRef{}, Children: []worldItem{}, Backlinks: []worldRef{},
	}

	anc, err := s.queries.WorldAncestors(ctx, e.ID)
	if err != nil {
		internalError(w, err)
		return
	}
	for _, a := range anc {
		if master || a.Revealed { // ancestral secreto some do caminho
			out.Ancestors = append(out.Ancestors, worldRef{Slug: a.Slug, Title: a.Title, Kind: a.Kind, Revealed: a.Revealed})
		}
	}

	kids, err := s.queries.WorldChildren(ctx, sqlc.WorldChildrenParams{ParentID: e.ID, OnlyRevealed: !master})
	if err != nil {
		internalError(w, err)
		return
	}
	for _, c := range kids {
		out.Children = append(out.Children, worldItem{
			worldRef: worldRef{Slug: c.Slug, Title: c.Title, Kind: c.Kind, Revealed: c.Revealed},
			ID:       c.ID.String(), Summary: c.Summary, ImageURL: imageURL(c.Image),
		})
	}

	back, err := s.queries.WorldBacklinks(ctx, sqlc.WorldBacklinksParams{
		Keys: []string{e.Slug, slugify(e.Title)}, Self: e.ID, OnlyRevealed: !master,
	})
	if err != nil {
		internalError(w, err)
		return
	}
	for _, b := range back {
		out.Backlinks = append(out.Backlinks, worldRef{Slug: b.Slug, Title: b.Title, Kind: b.Kind, Revealed: b.Revealed})
	}

	if master {
		out.Master = &worldMaster{Notes: e.MasterNotes, MapID: uuidStr(e.MapID),
			MonsterSlug: e.MonsterSlug.String, MonsterSource: e.MonsterSource.String}
	}
	writeJSON(w, http.StatusOK, out)
}

type worldIn struct {
	Kind          string `json:"kind"`
	Title         string `json:"title"`
	Summary       string `json:"summary"`
	Body          string `json:"body"`
	MasterNotes   string `json:"masterNotes"`
	ParentID      string `json:"parentId"`
	MapID         string `json:"mapId"`
	MonsterSlug   string `json:"monsterSlug"`
	MonsterSource string `json:"monsterSource"`
	Revealed      bool   `json:"revealed"`
}

// validateWorld converte e confere a entrada. self = id da entrada sendo editada
// (inválido na criação). Devolve a mensagem de erro para o usuário, se houver.
func (s *Server) validateWorld(r *http.Request, in *worldIn, self pgtype.UUID) (p sqlc.CreateWorldEntryParams, msg string, err error) {
	ctx := r.Context()
	in.Title = strings.TrimSpace(in.Title)
	if !worldKinds[in.Kind] {
		return p, "tipo inválido", nil
	}
	if n := utf8.RuneCountInString(in.Title); n < 1 || n > 120 {
		return p, "o título precisa ter de 1 a 120 caracteres", nil
	}
	if len(in.Body) > 200_000 || len(in.MasterNotes) > 200_000 || len(in.Summary) > 2_000 {
		return p, "texto grande demais", nil
	}
	p = sqlc.CreateWorldEntryParams{
		Kind: in.Kind, Title: in.Title, Summary: strings.TrimSpace(in.Summary), Body: in.Body,
		MasterNotes: in.MasterNotes, Revealed: in.Revealed, Links: extractLinks(in.Body),
	}

	if in.ParentID != "" {
		pid, ok := parseUUID(in.ParentID)
		if !ok {
			return p, "\"dentro de\" inválido", nil
		}
		if self.Valid {
			if pid == self {
				return p, "uma entrada não pode estar dentro de si mesma", nil
			}
			// Ciclo: o novo pai não pode estar DENTRO desta entrada.
			cyc, err := s.queries.WorldIsDescendant(ctx, sqlc.WorldIsDescendantParams{Root: self, Candidate: pid})
			if err != nil {
				return p, "", err
			}
			if cyc {
				return p, "isso criaria um ciclo: o novo \"dentro de\" já está dentro desta entrada", nil
			}
		}
		if _, err := s.queries.GetWorldEntryByID(ctx, pid); errors.Is(err, pgx.ErrNoRows) {
			return p, "\"dentro de\" não encontrado", nil
		} else if err != nil {
			return p, "", err
		}
		p.ParentID = pid
	}
	if in.MapID != "" {
		mid, ok := parseUUID(in.MapID)
		if !ok {
			return p, "mapa inválido", nil
		}
		if _, err := s.queries.GetMap(ctx, mid); errors.Is(err, pgx.ErrNoRows) {
			return p, "mapa não encontrado", nil
		} else if err != nil {
			return p, "", err
		}
		p.MapID = mid
	}
	if in.MonsterSlug != "" {
		if _, err := s.queries.GetMonsterForToken(ctx, sqlc.GetMonsterForTokenParams{Slug: in.MonsterSlug, Source: in.MonsterSource}); errors.Is(err, pgx.ErrNoRows) {
			return p, "ficha de combate não encontrada no compêndio", nil
		} else if err != nil {
			return p, "", err
		}
		p.MonsterSlug, p.MonsterSource = optText(in.MonsterSlug), optText(in.MonsterSource)
	}
	return p, "", nil
}

// POST /api/world
func (s *Server) handleCreateWorld(w http.ResponseWriter, r *http.Request) {
	var in worldIn
	if !readJSON(w, r, &in) {
		return
	}
	p, msg, err := s.validateWorld(r, &in, pgtype.UUID{})
	if err != nil {
		internalError(w, err)
		return
	} else if msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	// slug a partir do título; repetido → "-2", "-3"...
	base := slugify(in.Title)
	p.Slug = base
	for i := 2; ; i++ {
		exists, err := s.queries.WorldSlugExists(r.Context(), p.Slug)
		if err != nil {
			internalError(w, err)
			return
		}
		if !exists {
			break
		}
		p.Slug = fmt.Sprintf("%s-%d", base, i)
	}
	e, err := s.queries.CreateWorldEntry(r.Context(), p)
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"slug": e.Slug})
}

// PUT /api/world/{slug} — o slug não muda ao renomear (links antigos continuam valendo).
func (s *Server) handleUpdateWorld(w http.ResponseWriter, r *http.Request) {
	e, ok := s.loadWorld(w, r)
	if !ok {
		return
	}
	var in worldIn
	if !readJSON(w, r, &in) {
		return
	}
	p, msg, err := s.validateWorld(r, &in, e.ID)
	if err != nil {
		internalError(w, err)
		return
	} else if msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	_, err = s.queries.UpdateWorldEntry(r.Context(), sqlc.UpdateWorldEntryParams{
		ID: e.ID, Kind: p.Kind, Title: p.Title, Summary: p.Summary, Body: p.Body, MasterNotes: p.MasterNotes,
		ParentID: p.ParentID, MapID: p.MapID, MonsterSlug: p.MonsterSlug, MonsterSource: p.MonsterSource,
		Revealed: p.Revealed, Links: p.Links,
	})
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"slug": e.Slug})
}

// PATCH /api/world/{slug} {"revealed": bool} — o botão rápido "revelar".
func (s *Server) handleRevealWorld(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Revealed bool `json:"revealed"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	n, err := s.queries.SetWorldRevealed(r.Context(), sqlc.SetWorldRevealedParams{Slug: r.PathValue("slug"), Revealed: in.Revealed})
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "entrada não encontrada")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleDeleteWorld(w http.ResponseWriter, r *http.Request) {
	img, err := s.queries.DeleteWorldEntry(r.Context(), r.PathValue("slug"))
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "entrada não encontrada")
		return
	} else if err != nil {
		internalError(w, err)
		return
	}
	s.uploads.Remove(img.String) // as entradas "dentro" dela ficam soltas (ON DELETE SET NULL)
	w.WriteHeader(http.StatusNoContent)
}

// POST /api/world/{slug}/image (multipart, campo "image")
func (s *Server) handleWorldImage(w http.ResponseWriter, r *http.Request) {
	e, ok := s.loadWorld(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 6<<20)
	file, _, err := r.FormFile("image")
	if err != nil {
		writeError(w, http.StatusBadRequest, "envie a imagem no campo \"image\" (máx. 5 MB)")
		return
	}
	defer file.Close()
	name, err := s.uploads.Save(file)
	switch {
	case errors.Is(err, uploads.ErrNotImage):
		writeError(w, http.StatusBadRequest, err.Error())
		return
	case errors.Is(err, uploads.ErrTooLarge):
		writeError(w, http.StatusRequestEntityTooLarge, "a imagem passa de 5 MB")
		return
	case err != nil:
		internalError(w, err)
		return
	}
	old, err := s.queries.SetWorldImage(r.Context(), sqlc.SetWorldImageParams{ID: e.ID, Image: pgtype.Text{String: name, Valid: true}})
	if err != nil {
		s.uploads.Remove(name)
		internalError(w, err)
		return
	}
	s.uploads.Remove(old.String)
	writeJSON(w, http.StatusOK, map[string]string{"imageUrl": uploads.URL(name)})
}

// loadWorld busca pelo slug. Para quem não é mestre, entrada secreta = 404:
// a resposta é IGUAL à de uma entrada que não existe (não vaza que existe).
func (s *Server) loadWorld(w http.ResponseWriter, r *http.Request) (sqlc.WorldEntry, bool) {
	e, err := s.queries.GetWorldEntry(r.Context(), r.PathValue("slug"))
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !e.Revealed && !currentUser(r).IsMaster) {
		writeError(w, http.StatusNotFound, "entrada não encontrada")
		return e, false
	} else if err != nil {
		internalError(w, err)
		return e, false
	}
	return e, true
}

// [[Cidadela de Vorn]] ou [[cidadela-de-vorn|a cidadela]] → "cidadela-de-vorn"
var wikiLink = regexp.MustCompile(`\[\[([^\]|]+)(?:\|[^\]]*)?\]\]`)

func extractLinks(body string) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, m := range wikiLink.FindAllStringSubmatch(body, -1) {
		target := strings.TrimSpace(m[1])
		if target == "" {
			continue // [[ ]] vazio não é link
		}
		if k := slugify(target); !seen[k] {
			seen[k] = true
			out = append(out, k)
		}
	}
	return out
}

func optText(s string) pgtype.Text { return pgtype.Text{String: s, Valid: s != ""} }
