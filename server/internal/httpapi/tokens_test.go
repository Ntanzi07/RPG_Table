package httpapi

import (
	"testing"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/fog"
)

// Token oculto nunca pode chegar à mesa (só ao mestre).
func TestForViewerHidesHiddenTokens(t *testing.T) {
	st := tableState{Tokens: []tokenOut{{ID: "a", Label: "Goblin"}, {ID: "b", Label: "Ogro", Hidden: true}}}
	if got := st.forViewer(true).Tokens; len(got) != 2 {
		t.Fatalf("mestre deveria ver 2, viu %d", len(got))
	}
	got := st.forViewer(false).Tokens
	if len(got) != 1 || got[0].ID != "a" {
		t.Fatalf("mesa viu %+v", got)
	}
	if len(st.Tokens) != 2 {
		t.Fatal("forViewer alterou o estado original")
	}
}

func TestInBounds(t *testing.T) {
	// 1400×1050, quadrado 70, deslocamento 20/35 → colunas -1..19, linhas -1..14
	m := sqlc.Map{Width: 1400, Height: 1050, GridSize: 70, GridOffsetX: 20, GridOffsetY: 35}
	cases := []struct {
		col, row int32
		ok       bool
	}{{0, 0, true}, {-1, -1, true}, {19, 14, true}, {20, 0, false}, {0, 15, false}, {-2, 0, false}}
	for _, c := range cases {
		if got := inBounds(m, c.col, c.row); got != c.ok {
			t.Errorf("inBounds(%d,%d) = %v, quero %v", c.col, c.row, got, c.ok)
		}
	}
}

// Com névoa: token inteiramente coberto não chega à mesa; meio revelado chega.
func TestForViewerFog(t *testing.T) {
	f := fog.New()
	f.Reveal(fog.Rect{C1: 0, R1: 0, C2: 4, R2: 4})
	st := tableState{fog: f, Tokens: []tokenOut{
		{ID: "na-sala", Col: 2, Row: 2, Size: 1},
		{ID: "no-escuro", Col: 10, Row: 10, Size: 1},
		{ID: "ogro-na-porta", Col: 4, Row: 4, Size: 2}, // 4..5: toca o 4,4 revelado
	}}
	var ids []string
	for _, tk := range st.forViewer(false).Tokens {
		ids = append(ids, tk.ID)
	}
	if len(ids) != 2 || ids[0] != "na-sala" || ids[1] != "ogro-na-porta" {
		t.Fatalf("mesa viu %v", ids)
	}
	if len(st.forViewer(true).Tokens) != 3 {
		t.Fatal("mestre deveria ver todos")
	}
}

func TestMonsterSpeed(t *testing.T) {
	cases := map[string]int{
		`{"walk": "30 ft."}`:                         30,
		`{"walk": "40 ft.", "fly": "80 ft."}`:        40, // anda: usa o andar
		`{"walk": "0 ft.", "fly": "40 ft. (hover)"}`: 40, // fantasma: só voa
		`{"swim": "50 ft.", "walk": "15 ft."}`:       15,
		`{"hover": true, "fly": 60}`:                 60,
		``:                                           0,
		`lixo`:                                       0,
	}
	for in, want := range cases {
		if got := monsterSpeed(in); got != want {
			t.Errorf("monsterSpeed(%q) = %d, quero %d", in, got, want)
		}
	}
}
