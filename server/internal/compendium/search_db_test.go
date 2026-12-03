package compendium

import (
	"context"
	"encoding/json"
	"net/url"
	"os"
	"strconv"
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"rpgtable/internal/db/sqlc"
)

// Teste de integração (só leitura): roda contra um banco com o compêndio
// importado, se TEST_DATABASE_URL estiver definida; senão é pulado.
//
//	TEST_DATABASE_URL=postgres://rpg:...@127.0.0.1:5432/rpg go test ./internal/compendium/
func TestSearchFiltersDB(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("sem TEST_DATABASE_URL")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	q := sqlc.New(pool)
	text := func(s string) pgtype.Text { return pgtype.Text{String: s, Valid: s != ""} }
	num := func(f *float64) pgtype.Numeric {
		var n pgtype.Numeric
		if f != nil {
			_ = n.Scan(strconv.FormatFloat(*f, 'f', -1, 64))
		}
		return n
	}
	search := func(kind string, v url.Values) (int64, []sqlc.SearchEntriesRow) {
		t.Helper()
		min, max := CRRange(kind, v)
		rows, err := q.SearchEntries(ctx, sqlc.SearchEntriesParams{
			Kind: text(kind), Filter: MetaFilter(kind, v), CrMin: num(min), CrMax: num(max), Lim: 200,
		})
		if err != nil {
			t.Fatal(err)
		}
		if len(rows) == 0 {
			return 0, nil
		}
		return rows[0].Total, rows
	}

	all, _ := search("spells", url.Values{}) // filtro nil tem que virar NULL (sem filtro)
	evoc, rows := search("spells", url.Values{"school": {"Evocation"}, "level": {"3"}})
	if all == 0 || evoc == 0 || evoc >= all {
		t.Fatalf("magias: todas=%d evocação 3º=%d", all, evoc)
	}
	for _, r := range rows {
		var m struct {
			School string `json:"school"`
			Level  int    `json:"level"`
		}
		_ = json.Unmarshal(r.Meta, &m)
		if m.School != "Evocation" || m.Level != 3 {
			t.Errorf("%s fora do filtro: %+v", r.Slug, m)
		}
	}
	wiz, _ := search("spells", url.Values{"class": {"Wizard"}, "ritual": {"1"}})
	if wiz == 0 {
		t.Error("nenhum ritual de mago")
	}
	drag, rows := search("monsters", url.Values{"type": {"dragon"}, "cr_min": {"1"}, "cr_max": {"3"}})
	if drag == 0 {
		t.Error("nenhum dragão de ND 1–3")
	}
	for _, r := range rows {
		var m struct {
			CR   float64 `json:"cr"`
			Type string  `json:"type"`
		}
		_ = json.Unmarshal(r.Meta, &m)
		if m.Type != "dragon" || m.CR < 1 || m.CR > 3 {
			t.Errorf("%s fora do filtro: %+v", r.Slug, m)
		}
	}

	facets, err := q.Facets(ctx, sqlc.FacetsParams{Kind: "spells", Keys: FacetKeys("spells")})
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, f := range facets {
		seen[f.Key+"="+f.Val] = true
	}
	for _, want := range []string{"school=Evocation", "classes=Wizard", "level=0", "level=9"} {
		if !seen[want] {
			t.Errorf("faceta %s faltando", want)
		}
	}
}
