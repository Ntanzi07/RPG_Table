package httpapi

import (
	"encoding/json"
	"testing"
)

// Mesa congelada: jogadores e TV ficam com a foto; só a tela de trabalho do mestre vê o agora.
func TestFrozenTable(t *testing.T) {
	old := tableState{Tokens: []tokenOut{{ID: "a", Label: "Antes"}, {ID: "x", Label: "Emboscada", Hidden: true}}}
	raw, err := json.Marshal(old.forViewer(false))
	if err != nil {
		t.Fatal(err)
	}
	now := tableState{Tokens: []tokenOut{{ID: "a", Label: "Depois"}, {ID: "b", Label: "Dragão"}}, Frozen: true}
	if err := json.Unmarshal(raw, &now.photo); err != nil {
		t.Fatal(err)
	}
	labels := func(v any) []string {
		b, _ := json.Marshal(v)
		var out struct {
			Tokens []tokenOut `json:"tokens"`
			Frozen bool       `json:"frozen"`
		}
		if err := json.Unmarshal(b, &out); err != nil {
			t.Fatal(err)
		}
		names := []string{}
		for _, tk := range out.Tokens {
			names = append(names, tk.Label)
		}
		if out.Frozen {
			names = append(names, "frozen")
		}
		return names
	}
	for _, f := range []func(bool) any{
		func(all bool) any { return tableFor(now, all) },
		func(all bool) any { return tableMsgFor(now, all) },
	} {
		if got := labels(f(false)); len(got) != 1 || got[0] != "Antes" {
			t.Fatalf("jogador com a mesa congelada: %v", got)
		}
		if got := labels(f(true)); len(got) != 3 || got[0] != "Depois" {
			t.Fatalf("mestre com a mesa congelada: %v", got)
		}
	}
	if seesAll(true, "mesa") || seesAll(false, "jogo") || !seesAll(true, "jogo") {
		t.Fatal("a TV vê como jogador, mesmo com a conta do mestre")
	}
}
