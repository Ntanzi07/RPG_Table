package rules

import (
	"slices"
	"strings"
	"testing"
)

// Antecedentes do Pacote Nysara: 2 perícias cada, referências que existem,
// escolhas de ferramenta chegam ao criador e as escolhidas entram na ficha.
func TestNysaraBackgrounds(t *testing.T) {
	c := srdCatalog(t)
	n := 0
	for key, raw := range c.entries {
		slug, ok := strings.CutPrefix(key, "backgrounds/")
		if !ok || !strings.Contains(string(raw), `"nysara"`) {
			continue
		}
		n++
		var bg backgroundData
		if !c.get("backgrounds", slug, &bg) {
			t.Fatalf("%s não decodifica", slug)
		}
		skills := 0
		for _, p := range bg.StartingProficiencies {
			if strings.HasPrefix(p.Index, "skill-") {
				skills++
			}
			var pd proficiencyData
			if !c.get("proficiencies", p.Index, &pd) {
				t.Errorf("%s: proficiência %s inexistente", slug, p.Index)
			}
		}
		if skills != 2 {
			t.Errorf("%s: %d perícias, quero 2", slug, skills)
		}
		// tools fixas + escolhas de ferramenta + idiomas = 2 (molde do Livro do Jogador)
		extra := len(bg.StartingProficiencies) - skills
		for _, ch := range bg.ProficiencyChoices {
			extra += ch.Choose
		}
		if bg.LanguageOptions != nil {
			extra += bg.LanguageOptions.Choose
		}
		if extra != 2 {
			t.Errorf("%s: %d ferramentas/idiomas, quero 2", slug, extra)
		}
		for _, e := range bg.StartingEquipment {
			var ed equipmentData
			if !c.get("equipment", e.Equipment.Index, &ed) {
				t.Errorf("%s: item %s inexistente", slug, e.Equipment.Index)
			}
		}

		opts := c.BuilderOptions("human", "", "fighter", slug, "", 1)
		if len(opts.Background.Picks) != len(bg.ProficiencyChoices)+boolInt(bg.LanguageOptions != nil) {
			t.Errorf("%s: criador mostra %d escolhas", slug, len(opts.Background.Picks))
		}
		for _, p := range opts.Background.Picks {
			if len(p.Options) == 0 {
				t.Errorf("%s: escolha %q sem opções", slug, p.Desc)
			}
		}
		if opts.Background.Gold <= 0 {
			t.Errorf("%s: sem ouro inicial", slug)
		}
	}
	if n < 12 {
		t.Fatalf("só %d antecedentes do pacote", n)
	}

	// A ferramenta escolhida no criador entra nas proficiências da ficha.
	got := c.Compute(Sheet{Race: "human", Background: "burgher",
		Classes: []ClassLevel{{Class: "fighter", Level: 1}}, AbilityMethod: "rolled",
		Abilities: Abilities{"str": 10, "dex": 10, "con": 10, "int": 10, "wis": 10, "cha": 10},
		Choices:   Choices{Proficiencies: []string{"smiths-tools"}}})
	if !slices.ContainsFunc(got.Proficiencies, func(p string) bool { return strings.Contains(p, "Smith") }) ||
		!slices.ContainsFunc(got.Skills, func(s SkillOut) bool { return s.Slug == "insight" && s.Proficient }) {
		t.Errorf("Burgher: proficiências %v", got.Proficiencies)
	}
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
