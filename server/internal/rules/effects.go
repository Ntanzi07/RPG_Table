package rules

import "strings"

// Efeitos de recursos que o SRD só descreve em texto e mudam um número da ficha.
// Tabela por slug do RECURSO (não da classe): uma classe da mesa que use o mesmo
// recurso ganha o mesmo efeito.

// Defesa sem armadura: base + DES + outro atributo.
var unarmoredDefense = map[string]struct {
	base    int
	ability string
	shield  bool // continua valendo com escudo
}{
	"barbarian-unarmored-defense": {10, "con", true},
	"monk-unarmored-defense":      {10, "wis", false},
	"draconic-resilience":         {13, "", true},
}

// PV a mais por nível: traço de raça conta o nível total; recurso, o da classe.
var extraHP = map[string]bool{"dwarven-toughness": true, "draconic-resilience": true}

// fightingStyles: os estilos escolhidos ("archery", "defense", "dueling"…).
func fightingStyles(list []FeatureChoice) map[string]bool {
	out := map[string]bool{}
	for _, ch := range list {
		for _, p := range ch.Picked {
			if _, style, ok := strings.Cut(p.Slug, "fighting-style-"); ok {
				out[style] = true
			}
		}
	}
	return out
}
