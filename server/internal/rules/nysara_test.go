package rules

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"

	"rpgtable/internal/compendium"
)

// Pacote Nysara (ADR 0024): o conteúdo original precisa funcionar no motor
// exatamente como o do SRD.

// Toda sub-raça aponta para uma raça que existe e para traços que existem;
// toda subclasse aponta para uma classe que existe.
func TestNysaraReferences(t *testing.T) {
	c := srdCatalog(t)
	has := func(kind, slug string) bool { var v map[string]any; return c.get(kind, slug, &v) }
	n := 0
	for key, raw := range c.entries {
		kind, slug, _ := strings.Cut(key, "/")
		if !strings.Contains(string(raw), `"source":"nysara"`) && !strings.Contains(string(raw), `"source": "nysara"`) {
			continue
		}
		n++
		switch kind {
		case "subraces":
			var sr raceData
			c.get("subraces", slug, &sr)
			if sr.Race == nil || !has("races", sr.Race.Index) {
				t.Errorf("sub-raça %s: raça inexistente", slug)
			}
			for _, tr := range sr.RacialTraits {
				if !has("traits", tr.Index) {
					t.Errorf("sub-raça %s: traço %s inexistente", slug, tr.Index)
				}
			}
		case "subclasses":
			var sc struct {
				Class    ref                   `json:"class"`
				Features []struct{ Level int } `json:"features"`
			}
			c.get("subclasses", slug, &sc)
			if !has("classes", sc.Class.Index) || len(sc.Features) == 0 {
				t.Errorf("subclasse %s: classe %q inexistente ou sem recursos", slug, sc.Class.Index)
			}
		}
	}
	if n < 50 {
		t.Fatalf("só %d entradas do pacote no catálogo — o pacote foi carregado?", n)
	}
}

// Clérigo 5 do Domínio do Limiar: recursos até o 5º nível (não o do 6º),
// armadura pesada da subclasse, e magias de domínio até o 3º círculo.
func TestNysaraClericThreshold(t *testing.T) {
	c := srdCatalog(t)
	got := c.Compute(Sheet{
		Race: "human", Background: "acolyte", AbilityMethod: "standard-array",
		Abilities: map[string]int{"str": 14, "dex": 10, "con": 13, "int": 8, "wis": 15, "cha": 12},
		Classes:   []ClassLevel{{Class: "cleric", Level: 5, Subclass: "dominio-do-limiar"}},
	})
	names := map[string]bool{}
	for _, f := range got.Features {
		names[f.Name] = true
	}
	for _, want := range []string{"Guardião da Porta", "Canalizar Divindade: Fechar a Fenda", "Proficiência Adicional"} {
		if !names[want] {
			t.Errorf("falta o recurso %q", want)
		}
	}
	if names["Passo do Limiar"] {
		t.Error("Passo do Limiar é do 6º nível e apareceu no 5º")
	}
	if !slices.Contains(got.Proficiencies, "Heavy Armor") {
		t.Errorf("armadura pesada da subclasse não entrou: %v", got.Proficiencies)
	}
	if len(got.Spellcasting) != 1 {
		t.Fatalf("spellcasting = %+v", got.Spellcasting)
	}
	var sp []string
	for _, s := range got.Spellcasting[0].SubclassSpells {
		sp = append(sp, s.Slug)
	}
	if len(sp) != 6 || !slices.Contains(sp, "blink") || slices.Contains(sp, "dimension-door") {
		t.Errorf("magias de domínio no 5º nível = %v (quero 6: até o 3º círculo)", sp)
	}
}

// Sub-raças: bônus de atributo somado e escolha de perícia do traço liberada.
func TestNysaraSubraces(t *testing.T) {
	c := srdCatalog(t)
	base := Sheet{
		Background: "acolyte", AbilityMethod: "standard-array",
		Abilities: map[string]int{"str": 8, "dex": 15, "con": 13, "int": 12, "wis": 14, "cha": 10},
		Classes:   []ClassLevel{{Class: "ranger", Level: 1}},
	}
	elf := base
	elf.Race, elf.Subrace = "elf", "elfo-estelar"
	got := c.Compute(elf)
	if got.Abilities["wis"].Racial != 1 || got.Abilities["dex"].Racial != 2 {
		t.Errorf("elfo estelar: bônus raciais SAB %d DES %d (quero 1 e 2)", got.Abilities["wis"].Racial, got.Abilities["dex"].Racial)
	}
	if hasWarning(got, "não pertence") || hasWarning(got, "não encontrada") {
		t.Errorf("avisos inesperados: %v", got.Warnings)
	}

	human := base
	human.Race, human.Subrace = "human", "humano-nascido-na-fenda"
	// patrulheiro escolhe 3 perícias; a Marca da Fenda libera +1 (4 no total)
	human.Skills = []string{"athletics", "survival", "stealth", "arcana"}
	got = c.Compute(human)
	if hasWarning(got, "perícias escolhidas") {
		t.Errorf("a perícia extra da Marca da Fenda não foi contada: %v", got.Warnings)
	}
	found := false
	for _, f := range got.Features {
		found = found || f.Name == "Marca da Fenda"
	}
	if !found {
		t.Error("traço Marca da Fenda não aparece")
	}
}

// Os JSONs do pacote são a fonte de verdade (edição à mão ou por IA). Este
// teste é o "revisor": cada subclasse dá recursos exatamente nos níveis da
// classe, e as magias de subclasse existem no SRD com o círculo certo.
func TestNysaraSubclassRules(t *testing.T) {
	levels := map[string][]int{
		"barbarian": {3, 6, 10, 14}, "bard": {3, 6, 14}, "cleric": {1, 2, 6, 8, 17}, "druid": {2, 6, 10, 14},
		"fighter": {3, 7, 10, 15, 18}, "monk": {3, 6, 11, 17}, "paladin": {3, 7, 15, 20}, "ranger": {3, 7, 11, 15},
		"rogue": {3, 9, 13, 17}, "sorcerer": {1, 6, 14, 18}, "warlock": {1, 6, 10, 14}, "wizard": {2, 6, 10, 14},
	}
	// nível da classe → círculo da magia ganha
	circle := map[string]map[int]int{
		"cleric":  {1: 1, 3: 2, 5: 3, 7: 4, 9: 5},
		"paladin": {3: 1, 5: 2, 9: 3, 13: 4, 17: 5},
		"warlock": {1: 1, 3: 2, 5: 3, 7: 4, 9: 5},
	}
	spellLevel := map[string]int{}
	profs := map[string]bool{}
	type sub struct {
		Index    string `json:"index"`
		Source   string `json:"source"`
		Class    ref    `json:"class"`
		Features []struct {
			Level int    `json:"level"`
			Name  string `json:"name"`
			Desc  string `json:"desc"`
		} `json:"features"`
		Proficiencies []ref `json:"proficiencies"`
		Spells        []struct {
			Prerequisites []struct{ Index string } `json:"prerequisites"`
			Spell         ref                      `json:"spell"`
		} `json:"spells"`
	}
	var subs []sub
	perClass := map[string]int{}
	err := compendium.EachEmbedded(func(kind, slug string, data json.RawMessage) {
		switch kind {
		case "spells":
			var s struct{ Level int }
			_ = json.Unmarshal(data, &s)
			spellLevel[slug] = s.Level
		case "proficiencies":
			profs[slug] = true
		case "subclasses":
			var s sub
			if json.Unmarshal(data, &s) == nil && s.Source == "nysara" {
				subs = append(subs, s)
			}
		}
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range subs {
		perClass[s.Class.Index]++
		want, ok := levels[s.Class.Index]
		if !ok {
			t.Errorf("%s: classe %q desconhecida", s.Index, s.Class.Index)
			continue
		}
		got := map[int]bool{}
		for _, f := range s.Features {
			got[f.Level] = true
			if len(f.Desc) < 40 {
				t.Errorf("%s / %s: descrição curta demais", s.Index, f.Name)
			}
		}
		for _, l := range want {
			if !got[l] {
				t.Errorf("%s: falta recurso no nível %d", s.Index, l)
			}
			delete(got, l)
		}
		for l := range got {
			t.Errorf("%s: recurso no nível %d, que não é nível de subclasse de %s", s.Index, l, s.Class.Index)
		}
		for _, p := range s.Proficiencies {
			if !profs[p.Index] {
				t.Errorf("%s: proficiência %q não existe", s.Index, p.Index)
			}
		}
		for _, sp := range s.Spells {
			lvl, exists := spellLevel[sp.Spell.Index]
			if !exists {
				t.Errorf("%s: magia %q não existe no SRD", s.Index, sp.Spell.Index)
				continue
			}
			for _, pr := range sp.Prerequisites {
				var n int
				fmt.Sscanf(strings.TrimPrefix(pr.Index, s.Class.Index+"-"), "%d", &n)
				if c, ok := circle[s.Class.Index][n]; !ok || c != lvl {
					t.Errorf("%s: %s (%dº círculo) no nível %d de %s", s.Index, sp.Spell.Index, lvl, n, s.Class.Index)
				}
			}
		}
	}
	for c := range levels {
		if perClass[c] < 3 {
			t.Errorf("%s: só %d subclasses no pacote", c, perClass[c])
		}
	}
}
