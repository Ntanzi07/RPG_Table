package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/compendium"
	"rpgtable/internal/db/sqlc"
)

// contentScope: o que a pessoa vê no compêndio (ADR 0040). Numa campanha: o SRD, os pacotes
// que o mestre ligou e o conteúdo da mesa dela. Fora de campanha: todos os pacotes.
type contentScope struct {
	campaign pgtype.UUID
	packages []string    // nil = todos
	source   pgtype.Text // ?source=: só este pacote ("mesa" = o da campanha)
}

func (s *Server) contentScope(w http.ResponseWriter, r *http.Request) (sc contentScope, ok bool) {
	c, member, err := s.findCampaign(r)
	if err != nil {
		internalError(w, err)
		return sc, false
	}
	if member {
		sc.campaign = c.ID
		sc.packages = append([]string{compendium.SourceSRD}, c.Packages...)
	}
	if src := strings.TrimSpace(r.URL.Query().Get("source")); src != "" {
		sc.source = pgtype.Text{String: src, Valid: true}
	}
	return sc, true
}

// GET /api/compendium/kinds?source= → [{"kind":"spells","total":319}, ...]
func (s *Server) handleCompendiumKinds(w http.ResponseWriter, r *http.Request) {
	sc, ok := s.contentScope(w, r)
	if !ok {
		return
	}
	rows, err := s.queries.CountByKind(r.Context(), sqlc.CountByKindParams{Campaign: sc.campaign, Packages: sc.packages, Source: sc.source})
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

	sc, ok := s.contentScope(w, r)
	if !ok {
		return
	}
	params := sqlc.SearchEntriesParams{
		Campaign: sc.campaign, Packages: sc.packages, Source: sc.source,
		Lim: int32(limit), Off: int32(offset),
	}
	if k := strings.TrimSpace(qs.Get("kind")); k != "" {
		params.Kind = pgtype.Text{String: k, Valid: true}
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
	sc, ok := s.contentScope(w, r)
	if !ok {
		return
	}
	rows, err := s.queries.Facets(r.Context(), sqlc.FacetsParams{
		Kind: kind, Keys: keys, Campaign: sc.campaign, Packages: sc.packages, Source: sc.source,
	})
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
	sc, ok := s.contentScope(w, r)
	if !ok {
		return
	}
	e, err := s.queries.GetEntry(r.Context(), sqlc.GetEntryParams{
		Kind: r.PathValue("kind"), Slug: r.PathValue("slug"), Campaign: sc.campaign, Packages: sc.packages,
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

type packageOut struct {
	Source  string                `json:"source"`
	Title   string                `json:"title"`
	Enabled bool                  `json:"enabled"` // vale na campanha da requisição
	Entries int64                 `json:"entries"`
	Kinds   []sqlc.CountByKindRow `json:"kinds"` // o que tem dentro, do tipo mais numeroso ao menor
}

// GET /api/compendium/sources → todos os pacotes, com os ligados marcados. Dentro de uma
// campanha, o conteúdo da mesa vem por último, como um pacote (só se houver algum).
func (s *Server) handleCompendiumSources(w http.ResponseWriter, r *http.Request) {
	sc, ok := s.contentScope(w, r)
	if !ok {
		return
	}
	rows, err := s.queries.ListSources(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	counts, err := s.queries.CountBySourceKind(r.Context(), sc.campaign)
	if err != nil {
		internalError(w, err)
		return
	}
	rows = append(rows, sqlc.ListSourcesRow{Source: compendium.SourceMesa, Title: "Conteúdo da mesa"})
	out := make([]packageOut, 0, len(rows))
	for _, src := range rows {
		mesa := src.Source == compendium.SourceMesa
		p := packageOut{Source: src.Source, Title: src.Title, Kinds: []sqlc.CountByKindRow{},
			Enabled: mesa || sc.packages == nil || slices.Contains(sc.packages, src.Source)}
		for _, c := range counts {
			if c.Source == src.Source {
				p.Kinds = append(p.Kinds, sqlc.CountByKindRow{Kind: c.Kind, Total: c.Total})
				p.Entries += c.Total
			}
		}
		if !mesa || p.Entries > 0 {
			out = append(out, p)
		}
	}
	writeJSON(w, http.StatusOK, out)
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
