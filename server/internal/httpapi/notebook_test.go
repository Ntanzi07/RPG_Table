package httpapi

import (
	"testing"

	"rpgtable/internal/rules"
)

func TestCheckNotebook(t *testing.T) {
	str := func(s string) *string { return &s }
	inv := func(items ...rules.Item) *[]rules.Item { return &items }
	cases := []struct {
		name string
		p    notebookPatch
		ok   bool
	}{
		{"vazio", notebookPatch{}, true},
		{"nome com espaços", notebookPatch{Name: str("  Elfo  ")}, true},
		{"nome vazio", notebookPatch{Name: str("   ")}, false},
		{"item ok", notebookPatch{Inventory: inv(rules.Item{Kind: "equipment", Slug: "rope", Qty: 2})}, true},
		{"item qtd 0", notebookPatch{Inventory: inv(rules.Item{Kind: "equipment", Slug: "rope", Qty: 0})}, false},
		{"item tipo ruim", notebookPatch{Inventory: inv(rules.Item{Kind: "spells", Slug: "x", Qty: 1})}, false},
		{"inventário vazio", notebookPatch{Inventory: inv()}, true},
		{"moedas ok", notebookPatch{Currency: map[string]int{"gp": 15, "cp": 0}}, true},
		{"moeda negativa", notebookPatch{Currency: map[string]int{"gp": -1}}, false},
		{"moeda estranha", notebookPatch{Currency: map[string]int{"zz": 1}}, false},
	}
	for _, c := range cases {
		msg := checkNotebook(&c.p)
		if (msg == "") != c.ok {
			t.Errorf("%s: msg=%q, queria ok=%v", c.name, msg, c.ok)
		}
	}
	p := notebookPatch{Name: str("  Elfo  ")}
	checkNotebook(&p)
	if *p.Name != "Elfo" {
		t.Errorf("nome não foi aparado: %q", *p.Name)
	}
}
