package rules

import (
	"fmt"
	"slices"
	"strings"
	"testing"
)

func pickAll(c *Catalog, s Sheet) Sheet {
	s.Choices.Features = map[string][]string{}
	for range 400 { // marca uma opção por vez, como na tela
		var todo *FeatureChoice
		for _, ch := range c.Compute(s).Choices {
			if !ch.Done {
				todo = &ch
				break
			}
		}
		if todo == nil {
			return s
		}
		next := ""
		if f := todo.Spells; f != nil {
			for _, o := range c.allOf("spells") {
				var d spellData
				c.get("spells", o.Slug, &d)
				if d.Level >= f.Min && d.Level <= f.Max && (f.Class == "" || hasRef(d.Classes, f.Class)) &&
					!slices.ContainsFunc(todo.Picked, func(p PickedOption) bool { return p.Slug == o.Slug }) {
					next = o.Slug
					break
				}
			}
		}
		for _, o := range todo.Options {
			if o.Blocked == "" && (todo.Type == choiceAbility || !slices.ContainsFunc(todo.Picked, func(p PickedOption) bool { return p.Slug == o.Slug })) {
				next = o.Slug
				break
			}
		}
		if next == "" {
			return s // sem opção: o teste vê a pendência
		}
		s.Choices.Features[todo.Key] = append(s.Choices.Features[todo.Key], next)
	}
	return s
}

// As 12 classes, com a subclasse do SRD, em todos os níveis: toda escolha tem opção
// válida e, com tudo marcado, não sobra pendência.
func TestChoicesAllClasses(t *testing.T) {
	c := srdCatalog(t)
	subs := map[string]string{
		"barbarian": "berserker", "bard": "lore", "cleric": "life", "druid": "land", "fighter": "champion",
		"monk": "open-hand", "paladin": "devotion", "ranger": "hunter", "rogue": "thief",
		"sorcerer": "draconic", "warlock": "fiend", "wizard": "evocation",
	}
	for class, sub := range subs {
		for _, level := range []int{1, 2, 3, 4, 6, 7, 10, 11, 14, 17, 20} {
			s := Sheet{
				Race: "half-elf", Classes: []ClassLevel{{class, sub, level}}, AbilityMethod: "rolled",
				Abilities: Abilities{"str": 10, "dex": 10, "con": 10, "int": 10, "wis": 10, "cha": 10},
				Skills:    []string{"stealth", "perception", "insight", "arcana"},
				Spells:    []SpellRef{{Slug: "magic-missile"}, {Slug: "invisibility"}, {Slug: "fireball"}, {Slug: "fly"}},
			}
			got := c.Compute(pickAll(c, s))
			for _, ch := range got.Choices {
				if !ch.Done {
					t.Errorf("%s %d: %s ficou pendente (%d/%d)", class, level, ch.Key, len(ch.Picked), ch.Choose)
				}
			}
		}
	}
}

func choiceKeys(got Computed) string {
	keys := []string{}
	for _, ch := range got.Choices {
		keys = append(keys, fmt.Sprintf("%s:%d", ch.Key, ch.Choose))
	}
	return strings.Join(keys, " ")
}

func TestRangerFavoredEnemy(t *testing.T) {
	c := srdCatalog(t)
	s := Sheet{Race: "human", Classes: []ClassLevel{{"ranger", "", 1}}}
	if got := c.Compute(s); got.Choices[0].Slug != "favored-enemy-1-type" || got.Choices[0].Done {
		t.Errorf("sem escolha devia ficar pendente: %+v", got.Choices)
	}
	s.Choices.Features = map[string][]string{
		"favored-enemy-1-type":           {"humanoids"},
		"favored-enemy-1-type/humanoids": {"gnolls", "orcs"},
		"favored-enemy-1-type/language":  {"orc"},
		"favored-enemy-2-types":          {"fey"}, // só vale no 6º nível
	}
	got := c.Compute(s)
	i := slices.IndexFunc(got.Features, func(f Feature) bool { return f.Slug == "favored-enemy-1-type" })
	names := []string{}
	for _, p := range got.Features[i].Picks {
		names = append(names, p.Name)
	}
	if strings.Join(names, ",") != "Humanoids,Gnolls,Orcs,Orc" {
		t.Errorf("escolhas no recurso = %v", names)
	}
	if !slices.Contains(got.Languages, "Orc") {
		t.Errorf("idioma do inimigo favorito não entrou: %v", got.Languages)
	}
	if strings.Contains(choiceKeys(got), "favored-enemy-2-types") {
		t.Error("escolha do 6º nível apareceu no 1º")
	}
	s.Classes[0].Level = 6
	s.Choices.Features["favored-enemy-2-types"] = []string{"humanoids"}
	if got = c.Compute(s); !hasWarning(got, "já escolhida") {
		t.Errorf("o mesmo inimigo duas vezes devia avisar: %v", got.Warnings)
	}
}

func TestExpertiseDoublesProficiency(t *testing.T) {
	c := srdCatalog(t)
	s := Sheet{
		Race: "human", Classes: []ClassLevel{{"rogue", "", 1}}, Skills: []string{"stealth"},
		Abilities: Abilities{"dex": 9}, // 10 com o humano
	}
	s.Choices.Features = map[string][]string{"rogue-expertise-1": {"skill-stealth", "thieves-tools"}}
	got := c.Compute(s)
	for _, sk := range got.Skills {
		if sk.Slug == "stealth" && (sk.Mod != 4 || !sk.Expertise) {
			t.Errorf("furtividade = %+v, quero +4", sk)
		}
	}
	if !got.Choices[0].Done {
		t.Errorf("perícia + ferramentas completa a escolha: %v", got.Warnings)
	}
	s.Choices.Features["rogue-expertise-1"] = []string{"skill-arcana"}
	if got = c.Compute(s); !hasWarning(got, "sem proficiência") {
		t.Errorf("especialização sem proficiência devia avisar: %v", got.Warnings)
	}
}

func TestFightingStylesAndIncreases(t *testing.T) {
	c := srdCatalog(t)
	s := Sheet{
		Classes:   []ClassLevel{{"fighter", "champion", 10}},
		Abilities: Abilities{"str": 16, "dex": 14, "con": 10, "int": 10, "wis": 10, "cha": 10},
		Inventory: []Item{
			{Kind: "equipment", Slug: "chain-mail", Qty: 1, Equipped: true},
			{Kind: "equipment", Slug: "longsword", Qty: 1, Equipped: true},
			{Kind: "equipment", Slug: "longbow", Qty: 1, Equipped: true},
		},
	}
	s.Choices.Features = map[string][]string{
		"fighter-fighting-style":              {"fighter-fighting-style-dueling"},
		"additional-fighting-style":           {"fighter-fighting-style-defense"},
		"fighter-ability-score-improvement-1": {"str", "str"},
		"fighter-ability-score-improvement-2": {"feat:grappler"},
	}
	got := c.Compute(s)
	if got.AC != 17 {
		t.Errorf("CA = %d (%s), quero 16 + 1", got.AC, got.ACSource)
	}
	if got.Abilities["str"].Score != 18 {
		t.Errorf("FOR = %d, quero 18", got.Abilities["str"].Score)
	}
	if a := got.Attacks[0]; a.Damage != "1d8+6" || a.TwoHanded != "1d10+4" {
		t.Errorf("duelo: %+v", a)
	}
	for _, ch := range got.Choices {
		if ch.Key == "fighter-ability-score-improvement-2" && !ch.Done {
			t.Error("o talento ocupa o aumento inteiro")
		}
	}
	s.Choices.Features["additional-fighting-style"] = []string{"fighter-fighting-style-archery"}
	if a := c.Compute(s).Attacks[1]; a.AttackBonus != 2+4+2 {
		t.Errorf("arquearia: %+v", a)
	}
}

func TestWarlockInvocations(t *testing.T) {
	c := srdCatalog(t)
	s := Sheet{Classes: []ClassLevel{{"warlock", "fiend", 5}}}
	s.Choices.Features = map[string][]string{
		"pact-boon":            {"pact-of-the-tome"},
		"pact-of-the-tome":     {"guidance", "light", "shillelagh"},
		"eldritch-invocations": {"eldritch-invocation-thirsting-blade", "eldritch-invocation-agonizing-blast", "eldritch-invocation-devils-sight"},
	}
	got := c.Compute(s)
	if !hasWarning(got, "pede Pact of the Blade") || !hasWarning(got, "pede a magia Eldritch Blast") {
		t.Errorf("pré-requisitos: %v", got.Warnings)
	}
	if !strings.Contains(choiceKeys(got), "eldritch-invocations:3") {
		t.Errorf("bruxo 5 conhece 3 invocações: %s", choiceKeys(got))
	}
	if n := len(got.Spellcasting[0].SubclassSpells); n < 3 {
		t.Errorf("os truques do tomo deviam vir prontos: %v", got.Spellcasting[0].SubclassSpells)
	}
}

func TestLandCircleSpells(t *testing.T) {
	c := srdCatalog(t)
	s := Sheet{Classes: []ClassLevel{{"druid", "land", 3}}}
	s.Choices.Features = map[string][]string{"circle-of-the-land": {"circle-of-the-land-arctic"}}
	got := c.Compute(s).Spellcasting[0].SubclassSpells
	if len(got) != 2 || got[0].Slug != "hold-person" {
		t.Errorf("magias do ártico = %v", got)
	}
}

func TestMagicalSecretsFitKnown(t *testing.T) {
	c := srdCatalog(t)
	s := Sheet{Classes: []ClassLevel{{"bard", "lore", 10}}}
	s.Choices.Features = map[string][]string{"magical-secrets-1": {"fireball", "wish"}}
	got := c.Compute(s)
	if n := got.Spellcasting[0].SpellsKnown; n != 12 { // 14 na tabela, 2 delas são os segredos
		t.Errorf("magias conhecidas = %d, quero 12", n)
	}
	if !hasWarning(got, "círculo fora do permitido") {
		t.Errorf("Wish no 10º nível devia avisar: %v", got.Warnings)
	}
}

func TestUnarmoredAndExtraHP(t *testing.T) {
	c := srdCatalog(t)
	ab := Abilities{"str": 10, "dex": 14, "con": 16, "int": 10, "wis": 12, "cha": 10}
	ac := func(class, sub string) Computed {
		return c.Compute(Sheet{Classes: []ClassLevel{{class, sub, 1}}, Abilities: ab})
	}
	if got := ac("barbarian", ""); got.AC != 15 {
		t.Errorf("bárbaro: CA %d (%s)", got.AC, got.ACSource)
	}
	if got := ac("monk", ""); got.AC != 13 {
		t.Errorf("monge: CA %d (%s)", got.AC, got.ACSource)
	}
	if got := ac("sorcerer", "draconic"); got.AC != 15 || got.HPMax != 6+3+1 {
		t.Errorf("dracônico: CA %d, PV %d", got.AC, got.HPMax)
	}
}

func TestRaceChoicesAndBackgroundFeature(t *testing.T) {
	c := srdCatalog(t)
	got := c.Compute(Sheet{Race: "dragonborn", Background: "acolyte", Choices: Choices{Features: map[string][]string{"draconic-ancestry": {"draconic-ancestry-gold"}}}})
	if len(got.Choices) != 1 || !got.Choices[0].Done || len(got.Choices[0].Options) != 10 {
		t.Errorf("draconato: %+v", got.Choices)
	}
	if !slices.ContainsFunc(got.Features, func(f Feature) bool { return f.Name == "Shelter of the Faithful" && f.Desc != "" }) {
		t.Error("o recurso do acólito não apareceu")
	}
}
