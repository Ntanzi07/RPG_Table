package rules

import (
	"slices"
	"testing"
)

// Clérigo da Vida, gnomo das rochas, de cota de malha: o domínio dá armadura pesada.
func TestLifeClericHeavyArmor(t *testing.T) {
	c := srdCatalog(t)
	sheet := Sheet{
		Race: "gnome", Subrace: "rock-gnome",
		Classes:   []ClassLevel{{Class: "cleric", Subclass: "life", Level: 1}},
		Inventory: []Item{{Kind: "equipment", Slug: "chain-mail", Qty: 1, Equipped: true}},
	}
	got := c.Compute(sheet)
	if hasWarning(got, "armadura pesada") {
		t.Errorf("domínio da Vida dá armadura pesada: %v", got.Warnings)
	}
	if !slices.Contains(got.Proficiencies, "Heavy Armor") {
		t.Errorf("faltou Heavy Armor em %v", got.Proficiencies)
	}
	sheet.Classes[0].Subclass = "" // sem o domínio, o aviso continua
	if !hasWarning(c.Compute(sheet), "armadura pesada") {
		t.Error("clérigo sem domínio deveria receber o aviso")
	}
}

// Bardo do Conhecimento: três perícias a mais a partir do 3º nível.
func TestLoreBardSkills(t *testing.T) {
	c := srdCatalog(t)
	sheet := Sheet{
		Classes: []ClassLevel{{Class: "bard", Subclass: "lore", Level: 3}},
		Skills:  []string{"arcana", "history", "nature", "religion", "stealth", "insight"},
	}
	if got := c.Compute(sheet); hasWarning(got, "perícias escolhidas") {
		t.Errorf("3 da classe + 3 do colégio: %v", got.Warnings)
	}
	sheet.Skills = append(sheet.Skills, "medicine")
	if !hasWarning(c.Compute(sheet), "perícias escolhidas") {
		t.Error("a sétima perícia deveria avisar")
	}
	if n := len(c.BuilderOptions("", "", "bard", "", "lore", 3).Class.Picks); n != len(c.BuilderOptions("", "", "bard", "", "lore", 2).Class.Picks)+1 {
		t.Errorf("o criador deveria oferecer a escolha só no 3º nível (%d)", n)
	}
}

// Perícia fixa de uma subclasse da mesa conta de verdade no modificador.
func TestSubclassGrantsSkill(t *testing.T) {
	c := srdCatalog(t)
	c.Put("subclasses", "shadow", []byte(`{"index":"shadow","name":"Shadow","proficiencies":[{"index":"skill-stealth"}]}`))
	got := c.Compute(Sheet{Classes: []ClassLevel{{Class: "monk", Subclass: "shadow", Level: 3}}})
	for _, sk := range got.Skills {
		if sk.Slug == "stealth" && !sk.Proficient {
			t.Error("Stealth deveria ser proficiente")
		}
	}
}
