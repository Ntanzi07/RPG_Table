package rules

import (
	"strings"
	"testing"
)

func caster(class string, level int, wis, intel, cha int, spells ...SpellRef) Sheet {
	return Sheet{
		Race: "human", Classes: []ClassLevel{{Class: class, Level: level}}, AbilityMethod: "rolled",
		Abilities: Abilities{"str": 10, "dex": 10, "con": 10, "int": intel, "wis": wis, "cha": cha},
		Spells:    spells,
	}
}

func hasWarn(c Computed, part string) bool {
	for _, w := range c.Warnings {
		if strings.Contains(w, part) {
			return true
		}
	}
	return false
}

// Limites por classe (humano dá +1 em tudo).
func TestSpellLimits(t *testing.T) {
	c := srdCatalog(t)
	cases := []struct {
		class                      string
		level, wis, intel, cha     int
		mode                       string
		cantrips, known, prep, max int
	}{
		{"wizard", 1, 10, 15, 10, "spellbook", 3, 6, 4, 1},  // INT 16 → +3; 3+1 preparadas
		{"wizard", 5, 10, 15, 10, "spellbook", 4, 14, 8, 3}, // grimório 6+2×4
		{"cleric", 3, 15, 10, 10, "prepared", 3, 0, 6, 2},   // SAB 16 → +3; 3+3
		{"paladin", 2, 10, 10, 13, "prepared", 0, 0, 3, 1},  // CAR 14 → +2; 2+1
		{"bard", 1, 10, 10, 15, "known", 2, 4, 0, 1},
		{"warlock", 3, 10, 10, 15, "known", 2, 4, 0, 2}, // Magia de Pacto: espaços de 2º
		{"ranger", 1, 10, 10, 10, "known", 0, 0, 0, 0},  // ainda não conjura
	}
	for _, tc := range cases {
		got := c.Compute(caster(tc.class, tc.level, tc.wis, tc.intel, tc.cha))
		if len(got.Spellcasting) != 1 {
			t.Errorf("%s %d: %d entradas de conjuração", tc.class, tc.level, len(got.Spellcasting))
			continue
		}
		sc := got.Spellcasting[0]
		if sc.Mode != tc.mode || sc.CantripsKnown != tc.cantrips || sc.SpellsKnown != tc.known || sc.PreparedMax != tc.prep || sc.MaxLevel != tc.max {
			t.Errorf("%s %d: modo=%s truques=%d conhecidas=%d preparadas=%d máx=%d; quero %s %d %d %d %d",
				tc.class, tc.level, sc.Mode, sc.CantripsKnown, sc.SpellsKnown, sc.PreparedMax, sc.MaxLevel,
				tc.mode, tc.cantrips, tc.known, tc.prep, tc.max)
		}
	}
}

// Magias escolhidas: resolvidas no compêndio, avisos de lista, círculo e quantidade.
func TestChosenSpells(t *testing.T) {
	c := srdCatalog(t)
	got := c.Compute(caster("wizard", 1, 10, 15, 10,
		SpellRef{Slug: "fire-bolt"}, SpellRef{Slug: "magic-missile", Prepared: true},
		SpellRef{Slug: "cure-wounds", Prepared: true}, // não é de mago
		SpellRef{Slug: "fireball"},                    // 3º círculo no nível 1
		SpellRef{Slug: "nao-existe"},
	))
	if len(got.Spells) != 4 {
		t.Fatalf("esperava 4 magias resolvidas, veio %d", len(got.Spells))
	}
	if got.Spells[0].Level != 0 || !got.Spells[0].Prepared || got.Spells[1].Name != "Magic Missile" {
		t.Errorf("magias resolvidas erradas: %+v", got.Spells[:2])
	}
	for _, w := range []string{"Cure Wounds não é da lista", "Fireball é de 3º círculo", "não encontrada"} {
		if !hasWarn(got, w) {
			t.Errorf("faltou aviso %q em %v", w, got.Warnings)
		}
	}
	if !got.Spells[2].OffList {
		t.Error("Cure Wounds deveria vir marcada como fora da lista")
	}

	many := []SpellRef{}
	for _, s := range []string{"bless", "command", "guiding-bolt", "healing-word", "sanctuary", "shield-of-faith"} {
		many = append(many, SpellRef{Slug: s, Prepared: true})
	}
	cl := c.Compute(caster("cleric", 1, 13, 10, 10, many...)) // SAB 14 → +2; 3 preparadas
	if !hasWarn(cl, "6 magias preparadas; a regra permite 3") {
		t.Errorf("faltou aviso de preparadas: %v", cl.Warnings)
	}
}
