package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/compendium"
	"rpgtable/internal/db/sqlc"
)

// GET /api/compendium/kinds → [{"kind":"spells","total":319}, ...]
func (s *Server) handleCompendiumKinds(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.CountByKind(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

type entrySummary struct {
	ID     pgtype.UUID     `json:"id"`
	Kind   string          `json:"kind"`
	Slug   string          `json:"slug"`
	Name   string          `json:"name"`
	NamePt pgtype.Text     `json:"namePt"`
	Source string          `json:"source"`
	Meta   json.RawMessage `json:"meta"`
}

// GET /api/compendium?kind=spells&q=fogo&limit=50&offset=0
func (s *Server) handleCompendiumSearch(w http.ResponseWriter, r *http.Request) {
	qs := r.URL.Query()
	limit := clampInt(qs.Get("limit"), 50, 1, 200)
	offset := clampInt(qs.Get("offset"), 0, 0, 1_000_000)

	params := sqlc.SearchEntriesParams{Lim: int32(limit), Off: int32(offset)}
	if k := strings.TrimSpace(qs.Get("kind")); k != "" {
		params.Kind = pgtype.Text{String: k, Valid: true}
	}
	if src := strings.TrimSpace(qs.Get("source")); src != "" {
		params.Source = pgtype.Text{String: src, Valid: true}
	}
	// Filtros por tipo (compendium/filters.go): só valem com o tipo escolhido.
	if params.Kind.Valid {
		params.Filter = compendium.MetaFilter(params.Kind.String, qs)
		crMin, crMax := compendium.CRRange(params.Kind.String, qs)
		params.CrMin, params.CrMax = numeric(crMin), numeric(crMax)
	}
	if q := strings.TrimSpace(qs.Get("q")); q != "" {
		params.Q = pgtype.Text{String: escapeLike(q), Valid: true}
	}

	rows, err := s.queries.SearchEntries(r.Context(), params)
	if err != nil {
		internalError(w, err)
		return
	}
	var total int64
	items := make([]entrySummary, 0, len(rows))
	for _, e := range rows {
		total = e.Total
		items = append(items, entrySummary{e.ID, e.Kind, e.Slug, e.Name, e.NamePt, e.Source, e.Meta})
	}
	writeJSON(w, http.StatusOK, map[string]any{"total": total, "items": items})
}

// GET /api/compendium/facets?kind=spells → {"school":[{"value":"Evocation","total":185}, ...], ...}
// Opções dos filtros da lista, com quantas entradas têm cada valor.
func (s *Server) handleCompendiumFacets(w http.ResponseWriter, r *http.Request) {
	kind := r.URL.Query().Get("kind")
	out := map[string][]compendium.FacetOption{}
	keys := compendium.FacetKeys(kind)
	if len(keys) == 0 {
		writeJSON(w, http.StatusOK, out)
		return
	}
	rows, err := s.queries.Facets(r.Context(), sqlc.FacetsParams{Kind: kind, Keys: keys})
	if err != nil {
		internalError(w, err)
		return
	}
	for _, k := range keys {
		out[k] = []compendium.FacetOption{}
	}
	for _, row := range rows {
		out[row.Key] = append(out[row.Key], compendium.FacetOption{Value: row.Val, Total: row.Total})
	}
	for k, opts := range out {
		compendium.SortFacet(k, opts)
	}
	writeJSON(w, http.StatusOK, out)
}

func numeric(v *float64) pgtype.Numeric {
	var n pgtype.Numeric
	if v != nil {
		_ = n.Scan(strconv.FormatFloat(*v, 'f', -1, 64))
	}
	return n
}

// GET /api/compendium/{kind}/{slug} → entrada completa.
func (s *Server) handleCompendiumGet(w http.ResponseWriter, r *http.Request) {
	e, err := s.queries.GetEntry(r.Context(), sqlc.GetEntryParams{
		Kind: r.PathValue("kind"), Slug: r.PathValue("slug"),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "não encontrado no compêndio")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, e)
}

// GET /api/compendium/sources → [{"source","title","entries"}] (filtro por livro)
func (s *Server) handleCompendiumSources(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListSources(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rows)
}

// GET /api/compendium/credits → texto de licença/atribuição (exigido pela CC-BY).
func (s *Server) handleCompendiumCredits(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/markdown; charset=utf-8")
	_, _ = w.Write([]byte(compendium.Notice()))
}

func clampInt(s string, def, min, max int) int {
	n, err := strconv.Atoi(s)
	if err != nil {
		return def
	}
	if n < min {
		return min
	}
	if n > max {
		return max
	}
	return n
}

// escapeLike: "%" e "_" são curingas no LIKE; quem busca "100%" quer o texto literal.
func escapeLike(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}
