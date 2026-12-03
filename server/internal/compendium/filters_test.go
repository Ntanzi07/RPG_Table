package compendium

import (
	"net/url"
	"testing"
)

func TestMetaFilter(t *testing.T) {
	q := url.Values{"level": {"3"}, "school": {"Evocation"}, "class": {"Wizard"}, "concentration": {"1"}, "ritual": {"0"}, "type": {"dragon"}}
	got := string(MetaFilter("spells", q))
	// "type" não é filtro de magia; ritual=0 não filtra; class vira lista (o meta guarda "classes": [...]).
	want := `{"classes":["Wizard"],"concentration":true,"level":3,"school":"Evocation"}`
	if got != want {
		t.Errorf("magia:\n got %s\nwant %s", got, want)
	}
	if f := MetaFilter("spells", url.Values{"level": {"abc"}}); f != nil {
		t.Errorf("nível inválido deveria ser ignorado: %s", f)
	}
	if f := MetaFilter("equipment", q); f != nil {
		t.Errorf("tipo sem filtros devolveu %s", f)
	}
}

func TestCRRange(t *testing.T) {
	min, max := CRRange("monsters", url.Values{"cr_min": {"1/4"}, "cr_max": {"5"}})
	if min == nil || *min != 0.25 || max == nil || *max != 5 {
		t.Errorf("faixa de ND: %v %v", min, max)
	}
	if min, _ := CRRange("spells", url.Values{"cr_min": {"1"}}); min != nil {
		t.Error("ND só vale para monstros")
	}
	if min, _ := CRRange("monsters", url.Values{"cr_min": {"1/0"}}); min != nil {
		t.Error("1/0 deveria ser ignorado")
	}
}

func TestSortFacet(t *testing.T) {
	opts := []FacetOption{{"Huge", 1}, {"Tiny", 1}, {"Medium", 1}}
	SortFacet("size", opts)
	if opts[0].Value != "Tiny" || opts[2].Value != "Huge" {
		t.Errorf("tamanho fora de ordem: %v", opts)
	}
	cr := []FacetOption{{"10", 1}, {"0.125", 1}, {"2", 1}}
	SortFacet("cr", cr)
	if cr[0].Value != "0.125" || cr[2].Value != "10" {
		t.Errorf("ND fora de ordem: %v", cr)
	}
}
