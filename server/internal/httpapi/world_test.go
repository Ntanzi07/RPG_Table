package httpapi

import (
	"reflect"
	"testing"
)

func TestExtractLinks(t *testing.T) {
	body := "Em [[Nysara Hell]] fica a [[Cidadela de Vorn|cidadela]]. De novo: [[nysara hell]]. Quebrado: [[ ]] [x](y)"
	got := extractLinks(body)
	want := []string{"nysara-hell", "cidadela-de-vorn"} // repetido conta 1 vez; "[[ ]]" é ignorado
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("extractLinks = %v, quero %v", got, want)
	}
}
