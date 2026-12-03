package compendium

import (
	"encoding/json"
	"net/url"
	"slices"
	"sort"
	"strconv"
	"strings"
)

// Filtros por tipo no compêndio (lista). Cada tipo aceita só alguns campos do
// "meta" (ver meta.go) — lista branca, nada de filtrar por chave arbitrária.
// O filtro vira um objeto JSON e o banco testa "meta @> filtro" (contém).

// FilterField: parâmetro da URL → campo do meta.
type FilterField struct {
	Param string // nome na URL (?school=Evocation)
	Key   string // chave no meta
	Type  string // "string" | "int" | "bool" | "list" (o meta guarda uma lista; o filtro pede um item)
}

var filterFields = map[string][]FilterField{
	"spells": {
		{"level", "level", "int"},
		{"school", "school", "string"},
		{"class", "classes", "list"},
		{"concentration", "concentration", "bool"},
		{"ritual", "ritual", "bool"},
		{"effect", "effects", "list"},
	},
	"monsters": {
		{"type", "type", "string"},
		{"subtype", "subtype", "string"},
		{"size", "size", "string"},
	},
	"magic-items": {
		{"rarity", "rarity", "string"},
		{"category", "category", "string"},
	},
	"equipment": {
		{"category", "category", "string"},
		{"sub", "sub", "string"},
	},
}

// Campos que viram opções (facetas) na tela, por tipo. "cr" é faixa (mín/máx).
// Os subtipos da barra do compêndio (ADR 0032) também são facetas: effects, type, category, sub.
var facetKeys = map[string][]string{
	"spells":      {"level", "school", "classes", "effects"},
	"monsters":    {"type", "subtype", "size", "cr"},
	"magic-items": {"rarity", "category"},
	"equipment":   {"category", "sub"},
}

// FacetKeys: campos do meta cujas opções a tela de filtros precisa.
func FacetKeys(kind string) []string { return facetKeys[kind] }

// MetaFilter monta o objeto do "meta @> ..." a partir da URL. nil = sem filtro.
// Valor inválido (nível "abc") é ignorado: a lista só não filtra por ele.
func MetaFilter(kind string, q url.Values) json.RawMessage {
	f := map[string]any{}
	for _, ff := range filterFields[kind] {
		v := strings.TrimSpace(q.Get(ff.Param))
		if v == "" {
			continue
		}
		switch ff.Type {
		case "string":
			f[ff.Key] = v
		case "list":
			f[ff.Key] = []string{v}
		case "int":
			if n, err := strconv.Atoi(v); err == nil {
				f[ff.Key] = n
			}
		case "bool":
			if v == "1" || v == "true" {
				f[ff.Key] = true
			}
		}
	}
	if len(f) == 0 {
		return nil
	}
	b, _ := json.Marshal(f)
	return b
}

// CRRange lê ?cr_min=&cr_max= (só monstros). Aceita "1/4" ou "0.25".
func CRRange(kind string, q url.Values) (min, max *float64) {
	if kind != "monsters" {
		return nil, nil
	}
	return parseCR(q.Get("cr_min")), parseCR(q.Get("cr_max"))
}

func parseCR(s string) *float64 {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	if a, b, ok := strings.Cut(s, "/"); ok {
		n, err1 := strconv.ParseFloat(a, 64)
		d, err2 := strconv.ParseFloat(b, 64)
		if err1 != nil || err2 != nil || d == 0 {
			return nil
		}
		v := n / d
		return &v
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return nil
	}
	return &v
}

// FacetOption: um valor possível do filtro e quantas entradas têm esse valor.
type FacetOption struct {
	Value string `json:"value"`
	Total int64  `json:"total"`
}

// Ordem "do livro" para o que não é alfabético.
var (
	sizeOrder   = []string{"Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"}
	rarityOrder = []string{"Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact", "Varies"}
)

// SortFacet ordena as opções: números pelo valor (nível, ND), tamanho e
// raridade na ordem do livro, o resto em ordem alfabética.
func SortFacet(key string, opts []FacetOption) {
	rank := func(order []string, v string) int {
		if i := slices.Index(order, v); i >= 0 {
			return i
		}
		return len(order)
	}
	sort.SliceStable(opts, func(i, j int) bool {
		a, b := opts[i].Value, opts[j].Value
		switch key {
		case "level", "cr":
			x, _ := strconv.ParseFloat(a, 64)
			y, _ := strconv.ParseFloat(b, 64)
			return x < y
		case "size":
			return rank(sizeOrder, a) < rank(sizeOrder, b)
		case "rarity":
			return rank(rarityOrder, a) < rank(rarityOrder, b)
		}
		return strings.ToLower(a) < strings.ToLower(b)
	})
}
