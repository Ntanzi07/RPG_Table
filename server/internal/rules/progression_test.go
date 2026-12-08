package rules

import "testing"

// Guerreiro do SRD: arquétipo no 3º, Surto de Ação como coluna, proficiência +4 no 9º.
// Com o Campeão (SRD), o Crítico Aprimorado entra no 3º como recurso da subclasse.
func TestProgressionFighterChampion(t *testing.T) {
	c := srdCatalog(t)
	p, ok := c.Progression("fighter", "champion")
	if !ok || len(p.Levels) != 20 {
		t.Fatalf("progressão: ok=%v níveis=%d", ok, len(p.Levels))
	}
	if p.SubclassLevel != 3 || p.SubclassName == "" {
		t.Errorf("subclasse: nível %d nome %q", p.SubclassLevel, p.SubclassName)
	}
	if p.Levels[8].ProfBonus != 4 {
		t.Errorf("proficiência no 9º = %d, quero 4", p.Levels[8].ProfBonus)
	}
	if !hasCol(p, "action_surges") || hasCol(p, "spell_slots_level_1") {
		t.Errorf("colunas erradas: %+v", p.Columns)
	}
	var sub bool
	for _, f := range p.Levels[2].Features {
		sub = sub || (f.Subclass && f.Slug == "improved-critical")
	}
	if !sub {
		t.Errorf("3º nível sem Crítico Aprimorado da subclasse: %+v", p.Levels[2].Features)
	}
}

// Mago: escolhe no 2º, colunas de truques e espaços; subclasse do Common Pack traz descrição junto.
func TestProgressionWizardPack(t *testing.T) {
	c := srdCatalog(t)
	var sub string
	for key := range c.entries {
		var sc struct {
			Class  ref    `json:"class"`
			Source string `json:"source"`
		}
		if len(key) > 11 && key[:11] == "subclasses/" && c.get("subclasses", key[11:], &sc) && sc.Class.Index == "wizard" && sc.Source == "common" {
			sub = key[11:]
			break
		}
	}
	if sub == "" {
		t.Fatal("nenhuma subclasse de mago do Common Pack no catálogo")
	}
	p, _ := c.Progression("wizard", sub)
	if p.SubclassLevel != 2 || !hasCol(p, "cantrips_known") || !hasCol(p, "spell_slots_level_9") {
		t.Errorf("mago: nível %d colunas %+v", p.SubclassLevel, p.Columns)
	}
	if p.Levels[0].Values["spell_slots_level_1"] != "2" {
		t.Errorf("mago 1: espaços de 1º = %q, quero 2", p.Levels[0].Values["spell_slots_level_1"])
	}
	found := false
	for _, f := range p.Levels[1].Features {
		found = found || (f.Subclass && f.Desc != "")
	}
	if !found {
		t.Errorf("mago 2: recurso da subclasse do Common Pack sem descrição: %+v", p.Levels[1].Features)
	}
	// Subclasse de outra classe é ignorada.
	if q, _ := c.Progression("fighter", sub); q.Subclass != "" {
		t.Errorf("subclasse de mago aceita no guerreiro")
	}
}

func hasCol(p Progression, key string) bool {
	for _, c := range p.Columns {
		if c.Key == key {
			return true
		}
	}
	return false
}
