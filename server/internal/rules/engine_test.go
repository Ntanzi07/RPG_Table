package rules

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"rpgtable/internal/compendium"
)

// Os testes usam o SRD embutido no binário: não precisam de banco.
// Rodar: go test ./internal/rules/

func srdCatalog(t *testing.T) *Catalog {
	t.Helper()
	c := NewCatalog()
	err := compendium.EachEmbedded(func(kind, slug string, data json.RawMessage) {
		if slices.Contains(Kinds, kind) {
			c.Put(kind, slug, data)
		}
	})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func hasWarning(c Computed, substr string) bool {
	for _, w := range c.Warnings {
		if strings.Contains(w, substr) {
			return true
		}
	}
	return false
}

func TestMod(t *testing.T) {
	cases := map[int]int{1: -5, 8: -1, 9: -1, 10: 0, 11: 0, 15: 2, 20: 5}
	for score, want := range cases {
		if got := Mod(score); got != want {
			t.Errorf("Mod(%d) = %d, quero %d", score, got, want)
		}
	}
}

func TestProficiencyBonus(t *testing.T) {
	cases := map[int]int{1: 2, 4: 2, 5: 3, 9: 4, 13: 5, 17: 6, 20: 6}
	for lvl, want := range cases {
		if got := ProficiencyBonus(lvl); got != want {
			t.Errorf("ProficiencyBonus(%d) = %d, quero %d", lvl, got, want)
		}
	}
}

// Anão da Colina, Guerreiro 1, compra de pontos, cota de malha + escudo + espada longa.
func TestHillDwarfFighter(t *testing.T) {
	c := srdCatalog(t)
	got := c.Compute(Sheet{
		Race: "dwarf", Subrace: "hill-dwarf", Background: "acolyte",
		Classes:       []ClassLevel{{Class: "fighter", Subclass: "champion", Level: 1}},
		AbilityMethod: "point-buy",
		Abilities:     Abilities{"str": 15, "dex": 10, "con": 14, "int": 8, "wis": 12, "cha": 10},
		Skills:        []string{"athletics", "perception"},
		Choices:       Choices{Features: map[string][]string{"fighter-fighting-style": {"fighter-fighting-style-protection"}}},
		Inventory: []Item{
			{Kind: "equipment", Slug: "chain-mail", Qty: 1, Equipped: true},
			{Kind: "equipment", Slug: "shield", Qty: 1, Equipped: true},
			{Kind: "equipment", Slug: "longsword", Qty: 1, Equipped: true},
		},
	})

	if len(got.Warnings) != 0 {
		t.Errorf("não esperava avisos: %v", got.Warnings)
	}
	check := func(name string, got, want int) {
		t.Helper()
		if got != want {
			t.Errorf("%s = %d, quero %d", name, got, want)
		}
	}
	check("CON final (14 + 2 anão)", got.Abilities["con"].Score, 16)
	check("SAB final (12 + 1 colina)", got.Abilities["wis"].Score, 13)
	check("bônus de proficiência", got.ProficiencyBonus, 2)
	check("PV (d10 cheio + CON 3 + 1 do Dwarven Toughness)", got.HPMax, 14)
	check("CA (cota 16 + escudo 2)", got.AC, 18)
	check("deslocamento anão", got.Speed, 25)
	check("percepção passiva (10 + SAB 1 + prof 2)", got.PassivePerception, 13)
	check("salvaguarda FOR (2 + prof 2)", got.Saves["str"].Mod, 4)
	check("salvaguarda DES (sem prof)", got.Saves["dex"].Mod, 0)

	if len(got.Attacks) != 1 {
		t.Fatalf("esperava 1 ataque, veio %d", len(got.Attacks))
	}
	a := got.Attacks[0]
	if a.AttackBonus != 4 || a.Damage != "1d8+2" || a.TwoHanded != "1d10+2" || !a.Proficient {
		t.Errorf("espada longa: %+v", a)
	}
	// Antecedente Acólito dá Intuição e Religião sem gastar escolha da classe.
	for _, s := range got.Skills {
		if (s.Slug == "insight" || s.Slug == "religion") && !s.Proficient {
			t.Errorf("%s deveria vir do antecedente", s.Slug)
		}
	}
}

// Alto Elfo Mago 1, conjunto padrão: espaços de magia e CD vêm dos dados.
func TestHighElfWizard(t *testing.T) {
	c := srdCatalog(t)
	got := c.Compute(Sheet{
		Race: "elf", Subrace: "high-elf",
		Classes:       []ClassLevel{{Class: "wizard", Level: 1}},
		AbilityMethod: "standard-array",
		Abilities:     Abilities{"str": 8, "dex": 14, "con": 13, "int": 15, "wis": 12, "cha": 10},
		Skills:        []string{"arcana", "history"},
		Choices:       Choices{Features: map[string][]string{"high-elf-cantrip": {"light"}, "extra-language": {"draconic"}}},
		Inventory:     []Item{{Kind: "equipment", Slug: "dagger", Qty: 1, Equipped: true}},
	})
	if len(got.Warnings) != 0 {
		t.Errorf("não esperava avisos: %v", got.Warnings)
	}
	if len(got.Spellcasting) != 1 {
		t.Fatalf("esperava conjuração")
	}
	sp := got.Spellcasting[0]
	// INT 15 + 1 (alto elfo) = 16 → mod 3. CD = 8 + 2 + 3 = 13.
	if sp.SaveDC != 13 || sp.AttackBonus != 5 || sp.Slots[1] != 2 || sp.CantripsKnown != 3 {
		t.Errorf("conjuração: %+v", sp)
	}
	// Elfo: Sentidos Aguçados dá Percepção.
	for _, s := range got.Skills {
		if s.Slug == "perception" && !s.Proficient {
			t.Error("elfo deveria ter Percepção pelo traço racial")
		}
	}
	// Adaga tem acuidade: usa DES (14 + 2 = 16 → +3), mago é proficiente em adagas.
	if a := got.Attacks[0]; a.AttackBonus != 5 || a.Damage != "1d4+3" {
		t.Errorf("adaga: %+v", a)
	}
	if got.AC != 13 { // 10 + DES 3
		t.Errorf("CA sem armadura = %d, quero 13", got.AC)
	}
}

func TestWarningsInsteadOfErrors(t *testing.T) {
	c := srdCatalog(t)
	got := c.Compute(Sheet{
		Race:          "dwarf",
		Classes:       []ClassLevel{{Class: "wizard", Level: 1}},
		AbilityMethod: "point-buy",
		Abilities:     Abilities{"str": 15, "dex": 15, "con": 15, "int": 15, "wis": 15, "cha": 15},
		Skills:        []string{"arcana", "history", "stealth"},
		Inventory:     []Item{{Kind: "equipment", Slug: "plate-armor", Equipped: true}},
	})
	for _, want := range []string{"pontos", "perícias escolhidas", "não está na lista", "armadura pesada"} {
		if !hasWarning(got, want) {
			t.Errorf("esperava aviso contendo %q; avisos: %v", want, got.Warnings)
		}
	}
	// Mesmo fora da regra, a ficha é calculada (a mesa decide).
	if got.AC != 18 {
		t.Errorf("CA com placas = %d, quero 18", got.AC)
	}
}

func TestUnknownContentWarns(t *testing.T) {
	c := srdCatalog(t)
	got := c.Compute(Sheet{
		Race: "tiefling-de-nysara", Classes: []ClassLevel{{Class: "fighter", Level: 3}},
		AbilityMethod: "rolled",
		Abilities:     Abilities{"str": 17, "dex": 12, "con": 15, "int": 9, "wis": 11, "cha": 13},
	})
	if !hasWarning(got, "não encontrada no compêndio") {
		t.Errorf("esperava aviso de raça desconhecida: %v", got.Warnings)
	}
	// Guerreiro 3: 10 + 6 + 6 + CON(2)×3 = 28
	if got.HPMax != 28 {
		t.Errorf("PV guerreiro 3 = %d, quero 28", got.HPMax)
	}
}

func TestBuilderFighter(t *testing.T) {
	c := srdCatalog(t)
	o := c.BuilderOptions("dwarf", "hill-dwarf", "fighter", "acolyte", "", 1)

	if o.Class.HitDie != 10 || len(o.Class.Saves) != 2 {
		t.Errorf("classe: %+v", o.Class)
	}
	// Perícias: escolha 2 da lista do guerreiro, alvo "skills", slugs sem prefixo.
	if len(o.Class.Picks) == 0 || o.Class.Picks[0].Target != "skills" || o.Class.Picks[0].Choose != 2 {
		t.Fatalf("picks da classe: %+v", o.Class.Picks)
	}
	if o.Class.Picks[0].Options[0].Slug != "acrobatics" {
		t.Errorf("slug deveria vir sem 'skill-': %+v", o.Class.Picks[0].Options[0])
	}
	// Equipamento: 4 escolhas; a 1ª é "(a) cota de malha OU (b) couro + arco + 20 flechas".
	eq := o.Class.Equipment
	if len(eq.Choices) != 4 {
		t.Fatalf("esperava 4 escolhas de equipamento, veio %d", len(eq.Choices))
	}
	first := eq.Choices[0].Alternatives
	if len(first) != 2 || first[0].Slots[0].Item.Slug != "chain-mail" || len(first[1].Slots) != 3 {
		t.Errorf("1ª escolha: %+v", first)
	}
	// 2ª: "(a) arma marcial + escudo": a arma é um pick da categoria (23 armas marciais).
	pick := eq.Choices[1].Alternatives[0].Slots[0].Pick
	if pick == nil || len(pick.Options) < 20 {
		t.Errorf("arma marcial deveria listar a categoria: %+v", pick)
	}
	// Acólito: Intuição e Religião concedidas; 2 idiomas à escolha de TODOS os idiomas.
	if !slices.Contains(o.GrantedSkills, "insight") || !slices.Contains(o.GrantedSkills, "religion") {
		t.Errorf("perícias concedidas: %v", o.GrantedSkills)
	}
	if len(o.Background.Picks) != 1 || o.Background.Picks[0].Choose != 2 || len(o.Background.Picks[0].Options) < 10 {
		t.Errorf("idiomas do acólito: %+v", o.Background.Picks)
	}
	if o.Background.Gold != 15 {
		t.Errorf("ouro do acólito = %d", o.Background.Gold)
	}
}

func TestBuilderNestedAndRaceChoices(t *testing.T) {
	c := srdCatalog(t)
	// Monge: ferramenta OU instrumento — escolha aninhada achatada numa lista só.
	monk := c.BuilderOptions("", "", "monk", "", "", 1)
	var tools *Pick
	for i := range monk.Class.Picks {
		if monk.Class.Picks[i].Target == "proficiencies" {
			tools = &monk.Class.Picks[i]
		}
	}
	if tools == nil || len(tools.Options) < 15 {
		t.Errorf("monge deveria ter ferramentas+instrumentos: %+v", tools)
	}
	// Meio-elfo: +1 em 2 atributos à escolha e 2 perícias (Versatilidade).
	he := c.BuilderOptions("half-elf", "", "", "", "", 1)
	if he.Race.AbilityBonus == nil || he.Race.AbilityBonus.Choose != 2 {
		t.Errorf("meio-elfo bônus: %+v", he.Race.AbilityBonus)
	}
	hasSkillPick := false
	for _, p := range he.Race.Picks {
		if p.Target == "skills" && p.Choose == 2 {
			hasSkillPick = true
		}
	}
	if !hasSkillPick {
		t.Errorf("meio-elfo deveria escolher 2 perícias: %+v", he.Race.Picks)
	}
}

func TestHalfElfChoicesApplied(t *testing.T) {
	c := srdCatalog(t)
	base := Sheet{
		Race: "half-elf", Classes: []ClassLevel{{Class: "bard", Level: 1}},
		AbilityMethod: "standard-array",
		Abilities:     Abilities{"str": 8, "dex": 14, "con": 13, "int": 10, "wis": 12, "cha": 15},
		Skills:        []string{"deception", "persuasion", "performance", "stealth", "insight"},
		Choices: Choices{
			RaceAbilities: []string{"dex", "con"},
			Proficiencies: []string{"lute", "flute", "drum"},
			Languages:     []string{"elvish"},
		},
	}
	got := c.Compute(base)
	if got.Abilities["dex"].Score != 15 || got.Abilities["cha"].Score != 17 {
		t.Errorf("DES %d (quero 15), CAR %d (quero 17: +2 fixo do meio-elfo)", got.Abilities["dex"].Score, got.Abilities["cha"].Score)
	}
	if !slices.Contains(got.Proficiencies, "Lute") {
		t.Errorf("alaúde deveria entrar nas proficiências: %v", got.Proficiencies)
	}
	if len(got.Warnings) != 0 {
		t.Errorf("não esperava avisos: %v", got.Warnings)
	}
	base.Choices.RaceAbilities = []string{"cha"}
	if got := c.Compute(base); !hasWarning(got, "não pode receber") || !hasWarning(got, "escolha 2") {
		t.Errorf("esperava avisos de bônus racial inválido: %v", got.Warnings)
	}
}

// Regressão: todo dado do SRD que o motor usa precisa decodificar nos structs.
// (Um traço com proficiency_choices em formato diferente sumia em silêncio.)
func TestAllRuleDataDecodes(t *testing.T) {
	c := srdCatalog(t)
	targets := map[string]func() any{
		"races": func() any { return &raceData{} }, "subraces": func() any { return &raceData{} },
		"traits": func() any { return &traitData{} }, "backgrounds": func() any { return &backgroundData{} },
		"classes": func() any { return &classData{} }, "levels": func() any { return &levelData{} },
		"proficiencies": func() any { return &proficiencyData{} }, "skills": func() any { return &skillData{} },
		"equipment": func() any { return &equipmentData{} },
	}
	for key, raw := range c.entries {
		kind := key[:strings.Index(key, "/")]
		mk, ok := targets[kind]
		if !ok {
			continue
		}
		if err := json.Unmarshal(raw, mk()); err != nil {
			t.Errorf("%s não decodifica: %v", key, err)
		}
	}
}

// Peso: soma por linha (× quantidade), capacidade = FOR × 15, item mágico sem peso.
func TestCarryWeight(t *testing.T) {
	c := srdCatalog(t)
	got := c.Compute(Sheet{
		Abilities: map[string]int{"str": 14, "dex": 10, "con": 10, "int": 10, "wis": 10, "cha": 10},
		Inventory: []Item{
			{Kind: "equipment", Slug: "chain-mail", Qty: 1, Equipped: true}, // 55 lb
			{Kind: "equipment", Slug: "dagger", Qty: 2},                     // 1 lb cada
			{Kind: "magic-items", Slug: "bag-of-holding", Qty: 1},
		},
	})
	if got.Carry.Capacity != 210 {
		t.Errorf("capacidade = %d, quero 210", got.Carry.Capacity)
	}
	if got.Carry.Weight != 57 {
		t.Errorf("peso = %v, quero 57", got.Carry.Weight)
	}
	w := got.Carry.ItemWeights
	if len(w) != 3 || w[0] == nil || *w[0] != 55 || w[1] == nil || *w[1] != 2 || w[2] != nil {
		t.Errorf("pesos por linha errados: %v", w)
	}
}
