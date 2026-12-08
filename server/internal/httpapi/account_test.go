package httpapi

import "testing"

func TestParseCrop(t *testing.T) {
	ok := map[string]string{
		"":   "{}",
		"{}": "{}",
		`{"tall":{"x":50,"y":20.5,"zoom":140},"outro":1}`:                       `{"tall":{"x":50,"y":20.5,"zoom":140}}`,
		`{"square":{"x":0,"y":100,"zoom":400}}`:                                 `{"square":{"x":0,"y":100,"zoom":400}}`,
		`{"wide":{"x":40,"y":50,"zoom":215},"card":{"x":50,"y":35,"zoom":100}}`: `{"wide":{"x":40,"y":50,"zoom":215},"card":{"x":50,"y":35,"zoom":100}}`,
	}
	for in, want := range ok {
		if got, valid := parseCrop(in); !valid || string(got) != want {
			t.Errorf("parseCrop(%q) = %s, %v; queria %s", in, got, valid, want)
		}
	}
	for _, in := range []string{"x", `{"tall":{"x":-1,"y":0,"zoom":100}}`, `{"square":{"x":50,"y":50,"zoom":99}}`, `{"square":{"x":50,"y":50}}`, `{"wide":{"x":101,"y":50,"zoom":100}}`, `{"card":{"x":50,"y":50,"zoom":401}}`} {
		if _, valid := parseCrop(in); valid {
			t.Errorf("parseCrop(%q) devia recusar", in)
		}
	}
}
