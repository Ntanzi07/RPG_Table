package httpapi

import "testing"

func TestTurnOrder(t *testing.T) {
	n := func(v int) *int { return &v }
	order := turnOrder([]tokenOut{
		{ID: "goblin", Kind: "monster", Initiative: n(15)},
		{ID: "bau", Kind: "marker"},
		{ID: "lyra", Kind: "character", Initiative: n(15)},
		{ID: "lobo", Kind: "monster", Initiative: n(20), Down: true},
		{ID: "mira", Kind: "character", Initiative: n(3)},
	})
	got := ""
	for _, f := range order {
		got += f.ID + " "
	}
	if got != "lobo lyra goblin mira " {
		t.Fatalf("ordem: %s", got)
	}
	for _, c := range []struct {
		from       string
		round, dir int
		want       string
		wantRound  int
	}{
		{"", 1, 1, "lyra", 1},      // começo: o lobo caiu, não tem turno
		{"mira", 1, 1, "lyra", 2},  // passou do último
		{"lyra", 2, -1, "mira", 1}, // volta uma rodada
		{"lyra", 1, -1, "lyra", 1}, // não há nada antes
		{"lobo", 1, 1, "lyra", 1},  // caiu na própria vez
	} {
		if id, r := stepTurn(order, c.from, c.round, c.dir); id != c.want || r != c.wantRound {
			t.Errorf("%s rodada %d dir %d: %s %d", c.from, c.round, c.dir, id, r)
		}
	}
	if id, r := stepTurn(nil, "", 1, 1); id != "" || r != 1 {
		t.Errorf("sem ninguém: %q %d", id, r)
	}
}
