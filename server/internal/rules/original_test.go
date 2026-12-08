package rules

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"
)

func originalSlugs(c *Catalog, kind string) (out []string) {
	for key, raw := range c.entries {
		slug, ok := strings.CutPrefix(key, kind+"/")
		var own struct{ Source string }
		if ok && json.Unmarshal(raw, &own) == nil && own.Source == "original" {
			out = append(out, slug)
		}
	}
	slices.Sort(out)
	return out
}

func testSheet(class, sub string, level int) Sheet {
	return Sheet{
		Race: "human", Background: "acolyte", AbilityMethod: "rolled",
		Abilities: Abilities{"str": 10, "dex": 10, "con": 10, "int": 10, "wis": 10, "cha": 10},
		Classes:   []ClassLevel{{Class: class, Level: level, Subclass: sub}},
	}
}

// Toda subclasse do Pacote Original, em todos os níveis: as escolhas dela têm opções
// válidas e, com tudo marcado, não sobra pendência.
func TestOriginalSubclassChoices(t *testing.T) {
	c := srdCatalog(t)
	subs := originalSlugs(c, "subclasses")
	if len(subs) < 28 {
		t.Fatalf("só %d subclasses no Pacote Original", len(subs))
	}
	for _, sub := range subs {
		var sc struct{ Class ref }
		c.get("subclasses", sub, &sc)
		for _, level := range []int{1, 3, 7, 11, 20} {
			s := testSheet(sc.Class.Index, sub, level)
			s.Skills = []string{"stealth", "perception", "insight", "arcana"}
			s.Spells = []SpellRef{{Slug: "magic-missile"}, {Slug: "invisibility"}, {Slug: "fireball"}, {Slug: "fly"}}
			for _, ch := range c.Compute(pickAll(c, s)).Choices {
				if !ch.Done {
					t.Errorf("%s %d: %s (%s) pendente: %d de %d", sub, level, ch.Key, ch.Name, len(ch.Picked), ch.Choose)
				}
			}
		}
	}
}

// Todo talento: marcado no 4º nível, o que ele pede tem opção e as proficiências existem.
func TestOriginalFeats(t *testing.T) {
	c := srdCatalog(t)
	feats := originalSlugs(c, "feats")
	if len(feats) < 41 {
		t.Fatalf("só %d talentos", len(feats))
	}
	asi := asiKey(t, c, "fighter")
	for _, slug := range feats {
		var fe featData
		c.get("feats", slug, &fe)
		for _, p := range fe.Proficiencies {
			var pd proficiencyData
			if !c.get("proficiencies", p.Index, &pd) {
				t.Errorf("%s: proficiência %s inexistente", slug, p.Index)
			}
		}
		s := testSheet("fighter", "champion", 4)
		s.Choices.Features = map[string][]string{asi: {FeatPrefix + slug}}
		for _, ch := range c.Compute(s).Choices {
			if ch.Kind != "feats" {
				continue
			}
			open := 0
			for _, o := range ch.Options {
				if o.Blocked == "" {
					open++
				}
			}
			if ch.Spells == nil && open < ch.Choose {
				t.Errorf("%s/%s: %d opções livres, pede %d", slug, ch.Key, open, ch.Choose)
			}
			if f := ch.Spells; f != nil && f.Class != "" && c.Name("classes", f.Class) == f.Class {
				t.Errorf("%s: classe de magia %q inexistente", slug, f.Class)
			}
		}
	}
}

func asiKey(t *testing.T, c *Catalog, class string) string {
	t.Helper()
	for _, ch := range c.Compute(testSheet(class, "", 4)).Choices {
		if ch.Type == choiceAbility {
			return ch.Key
		}
	}
	t.Fatal("sem escolha de atributo no 4º nível")
	return ""
}

// O talento muda a ficha: PV, iniciativa, deslocamento, passiva, atributo e salvaguarda.
func TestFeatEffects(t *testing.T) {
	c := srdCatalog(t)
	asi := asiKey(t, c, "fighter")
	base := c.Compute(testSheet("fighter", "champion", 4))
	seen := map[string]bool{}
	for _, slug := range originalSlugs(c, "feats") {
		var fe featData
		c.get("feats", slug, &fe)
		s := testSheet("fighter", "champion", 4)
		s.Choices.Features = map[string][]string{asi: {FeatPrefix + slug}}
		for _, ch := range c.Compute(s).Choices {
			if ch.Kind == "feats" && ch.Type == choiceIncrease {
				s.Choices.Features[ch.Key] = []string{ch.Options[0].Slug}
				got := c.Compute(s)
				ab := ch.Options[0].Slug
				if got.Abilities[ab].Score != base.Abilities[ab].Score+1 {
					t.Errorf("%s: %s = %d, quero +1", slug, ab, got.Abilities[ab].Score)
				}
				if ch.save && !got.Saves[ab].Proficient {
					t.Errorf("%s: sem a salvaguarda de %s", slug, ab)
				}
				seen["increase"], seen["save"] = true, seen["save"] || ch.save
			}
		}
		got, e := c.Compute(s), fe.Effects
		if e.Initiative > 0 || e.Speed > 0 || e.HPPerLevel > 0 || e.Passive > 0 {
			seen["effect"] = true
		}
		if !slices.ContainsFunc(got.Features, func(f Feature) bool { return f.Kind == "feats" && f.Slug == slug }) {
			t.Errorf("%s não aparece nos recursos", slug)
		}
		if got.Speed != base.Speed+e.Speed {
			t.Errorf("%s: deslocamento %d", slug, got.Speed)
		}
		if got.HPMax != base.HPMax+4*e.HPPerLevel+4*(got.Abilities["con"].Mod-base.Abilities["con"].Mod) {
			t.Errorf("%s: PV %d (base %d)", slug, got.HPMax, base.HPMax)
		}
		if got.Initiative != base.Initiative+e.Initiative+got.Abilities["dex"].Mod-base.Abilities["dex"].Mod {
			t.Errorf("%s: iniciativa %d", slug, got.Initiative)
		}
		if got.PassivePerception != base.PassivePerception+e.Passive+got.Abilities["wis"].Mod-base.Abilities["wis"].Mod {
			t.Errorf("%s: passiva %d", slug, got.PassivePerception)
		}
	}
	if !seen["increase"] || !seen["save"] || !seen["effect"] {
		t.Errorf("faltou exercitar: %v", seen)
	}
}

// Conjurador de um terço: magias de mago com INT, nada antes do 3º nível.
func TestThirdCaster(t *testing.T) {
	c := srdCatalog(t)
	if got := c.Compute(testSheet("fighter", "spellblade", 2)); len(got.Spellcasting) != 0 {
		t.Errorf("guerreiro 2 já conjura: %+v", got.Spellcasting)
	}
	for _, w := range []struct{ level, cantrips, known, max, first int }{
		{3, 2, 3, 1, 2}, {4, 2, 4, 1, 3}, {7, 2, 5, 2, 4}, {10, 3, 7, 2, 4}, {13, 3, 9, 3, 4}, {19, 3, 12, 4, 4}, {20, 3, 13, 4, 4},
	} {
		got := c.Compute(testSheet("fighter", "spellblade", w.level)).Spellcasting
		if len(got) != 1 {
			t.Fatalf("nível %d: %+v", w.level, got)
		}
		sp := got[0]
		if sp.List != "Wizard" || sp.Class != "Fighter" || sp.Ability != "int" ||
			fmt.Sprint(sp.CantripsKnown, sp.SpellsKnown, sp.MaxLevel, sp.Slots[1]) != fmt.Sprint(w.cantrips, w.known, w.max, w.first) {
			t.Errorf("nível %d: %+v", w.level, sp)
		}
	}
}

// Magias do patrono entram na lista do bruxo, mas não vêm de graça.
func TestPatronSpellsJoinList(t *testing.T) {
	c := srdCatalog(t)
	s := testSheet("warlock", "fiend", 3)
	s.Spells = []SpellRef{{Slug: "burning-hands"}}
	got := c.Compute(s)
	sp := got.Spellcasting[0]
	if len(sp.SubclassSpells) != 0 || len(sp.ListSpells) != 4 {
		t.Errorf("sempre com você %v, na lista %v (quero 0 e 4)", sp.SubclassSpells, sp.ListSpells)
	}
	if hasWarning(got, "não é da lista") {
		t.Errorf("magia do patrono avisou: %v", got.Warnings)
	}
}
