package rules

import (
	"sort"
	"strconv"
	"strings"
)

// O criador de ficha guiado (Parte 7) pergunta ao backend "que escolhas esta
// raça/classe/antecedente oferecem?". O SRD descreve isso com estruturas
// aninhadas e heterogêneas (options_array, equipment_category, multiple,
// choice dentro de choice...). Aqui elas viram um formato simples e uniforme,
// para o front só desenhar. A bagunça fica num lugar só, e testado.

type Option struct {
	Slug  string `json:"slug"`
	Name  string `json:"name"`
	Equip bool   `json:"equip,omitempty"` // armadura/escudo/arma: entra equipado
}

// Pick: "escolha N destas opções". Target diz onde a escolha vai na ficha.
type Pick struct {
	Desc    string   `json:"desc"`
	Choose  int      `json:"choose"`
	Target  string   `json:"target"` // "skills" | "proficiencies" | "languages"
	Options []Option `json:"options"`
}

type AbilityPick struct {
	Choose  int `json:"choose"`
	Options []struct {
		Ability string `json:"ability"`
		Bonus   int    `json:"bonus"`
	} `json:"options"`
}

type ItemQty struct {
	Slug  string `json:"slug"`
	Name  string `json:"name"`
	Qty   int    `json:"qty"`
	Equip bool   `json:"equip,omitempty"`
}

// equippable: armadura, escudo ou arma (o resto vai para a mochila).
func (c *Catalog) equippable(slug string) bool {
	var e equipmentData
	return c.get("equipment", slug, &e) && (e.ArmorClass != nil || (e.WeaponCategory != "" && e.Damage != nil))
}

// EquipSlot: dentro de uma alternativa, ou um item fixo, ou "escolha N de uma lista".
type EquipSlot struct {
	Item *ItemQty   `json:"item,omitempty"`
	Pick *EquipPick `json:"pick,omitempty"`
}

type EquipPick struct {
	Desc    string   `json:"desc"`
	Choose  int      `json:"choose"`
	Options []Option `json:"options"`
}

// EquipChoice: "(a) ... ou (b) ..." — o jogador escolhe UMA alternativa.
type EquipChoice struct {
	Desc         string             `json:"desc"`
	Alternatives []EquipAlternative `json:"alternatives"`
}

type EquipAlternative struct {
	Label string      `json:"label"`
	Slots []EquipSlot `json:"slots"`
}

type StartingEquipment struct {
	Fixed   []ItemQty     `json:"fixed"`
	Choices []EquipChoice `json:"choices"`
}

type BuilderOptions struct {
	Race struct {
		AbilityBonus *AbilityPick `json:"abilityBonus"`
		Picks        []Pick       `json:"picks"` // idiomas, perícias/ferramentas de traços
	} `json:"race"`
	Class struct {
		HitDie    int               `json:"hitDie"`
		Saves     []string          `json:"saves"`
		Picks     []Pick            `json:"picks"` // perícias e ferramentas da classe
		Equipment StartingEquipment `json:"equipment"`
	} `json:"class"`
	Background struct {
		Picks     []Pick            `json:"picks"`
		Equipment StartingEquipment `json:"equipment"`
		Gold      int               `json:"gold"` // em po
	} `json:"background"`
	GrantedSkills []string `json:"grantedSkills"` // já vêm de raça/antecedente/subclasse: não gastam escolha
}

// BuilderOptions monta as escolhas a partir dos slugs (qualquer um pode ser vazio).
// subclass e level só importam para as proficiências que a subclasse dá (subclass.go).
func (c *Catalog) BuilderOptions(race, subrace, class, background, subclass string, level int) BuilderOptions {
	var out BuilderOptions
	out.Race.Picks = []Pick{}
	out.Class.Picks = []Pick{}
	out.Class.Saves = []string{}
	out.Background.Picks = []Pick{}
	out.GrantedSkills = []string{}
	out.Class.Equipment = StartingEquipment{Fixed: []ItemQty{}, Choices: []EquipChoice{}}
	out.Background.Equipment = StartingEquipment{Fixed: []ItemQty{}, Choices: []EquipChoice{}}
	granted := map[string]bool{}

	// ----- raça -----
	var r, sr raceData
	if c.get("races", race, &r) {
		if r.AbilityBonusOptions != nil {
			ap := &AbilityPick{Choose: r.AbilityBonusOptions.Choose}
			for _, o := range r.AbilityBonusOptions.From.Options {
				ap.Options = append(ap.Options, struct {
					Ability string `json:"ability"`
					Bonus   int    `json:"bonus"`
				}{o.AbilityScore.Index, o.Bonus})
			}
			out.Race.AbilityBonus = ap
		}
		if r.LanguageOptions != nil {
			out.Race.Picks = append(out.Race.Picks, c.languagePick(*r.LanguageOptions, "Idiomas da raça"))
		}
	}
	c.get("subraces", subrace, &sr)
	for _, t := range append(r.Traits, sr.RacialTraits...) {
		var td traitData
		if !c.get("traits", t.Index, &td) {
			continue
		}
		for _, p := range td.Proficiencies {
			if sk, ok := strings.CutPrefix(p.Index, "skill-"); ok {
				granted[sk] = true
			}
		}
		if td.ProficiencyChoice != nil {
			out.Race.Picks = append(out.Race.Picks, proficiencyPick(*td.ProficiencyChoice, td.Name))
		}
	}

	// ----- classe -----
	var cd classData
	if c.get("classes", class, &cd) {
		out.Class.HitDie = cd.HitDie
		for _, st := range cd.SavingThrows {
			out.Class.Saves = append(out.Class.Saves, st.Index)
		}
		for _, ch := range cd.ProficiencyChoice {
			out.Class.Picks = append(out.Class.Picks, proficiencyPick(ch, cd.Name))
		}
		out.Class.Equipment = c.startingEquipment(cd.StartingEquipment, cd.StartingEquipmentOption)
	}

	fixed, skills := c.subclassGrants(subclass, level)
	for _, p := range fixed {
		if sk, ok := strings.CutPrefix(p, "skill-"); ok {
			granted[sk] = true
		}
	}
	if skills > 0 {
		out.Class.Picks = append(out.Class.Picks, Pick{
			Desc: c.Name("subclasses", subclass), Choose: skills, Target: "skills", Options: c.allOf("skills"),
		})
	}

	// ----- antecedente -----
	var bg backgroundData
	if c.get("backgrounds", background, &bg) {
		for _, p := range bg.StartingProficiencies {
			if sk, ok := strings.CutPrefix(p.Index, "skill-"); ok {
				granted[sk] = true
			}
		}
		for _, ch := range bg.ProficiencyChoices {
			out.Background.Picks = append(out.Background.Picks, proficiencyPick(ch, "Ferramentas do antecedente"))
		}
		if bg.LanguageOptions != nil {
			out.Background.Picks = append(out.Background.Picks, c.languagePick(*bg.LanguageOptions, "Idiomas do antecedente"))
		}
		out.Background.Equipment = c.startingEquipment(bg.StartingEquipment, bg.StartingEquipmentOption)
		if bg.StartingGold != nil && bg.StartingGold.Unit == "gp" {
			out.Background.Gold = bg.StartingGold.Quantity
		}
	}

	for sk := range granted {
		out.GrantedSkills = append(out.GrantedSkills, sk)
	}
	sort.Strings(out.GrantedSkills)
	return out
}

// proficiencyPick: perícias viram Target "skills" (slug sem o prefixo "skill-",
// igual ao que a ficha guarda); o resto (ferramentas, instrumentos) "proficiencies".
func proficiencyPick(ch choice, from string) Pick {
	opts := ch.flatten()
	p := Pick{Desc: ch.Desc, Choose: ch.Choose, Target: "proficiencies", Options: []Option{}}
	allSkills := len(opts) > 0
	for _, o := range opts {
		if !strings.HasPrefix(o.Index, "skill-") {
			allSkills = false
		}
	}
	for _, o := range opts {
		if allSkills {
			p.Options = append(p.Options, Option{Slug: strings.TrimPrefix(o.Index, "skill-"), Name: strings.TrimPrefix(o.Name, "Skill: ")})
		} else {
			p.Options = append(p.Options, Option{Slug: o.Index, Name: o.Name})
		}
	}
	if allSkills {
		p.Target = "skills"
	}
	if p.Desc == "" {
		p.Desc = from
	}
	return p
}

// languagePick: "resource_list" significa "qualquer idioma" → lista todos.
func (c *Catalog) languagePick(ch choice, desc string) Pick {
	p := Pick{Desc: desc, Choose: ch.Choose, Target: "languages", Options: []Option{}}
	if ch.From.OptionSetType == "resource_list" {
		p.Options = c.allOf("languages")
	} else {
		for _, o := range ch.flatten() {
			p.Options = append(p.Options, Option{Slug: o.Index, Name: o.Name})
		}
	}
	return p
}

func (c *Catalog) allOf(kind string) []Option {
	c.mu.RLock()
	defer c.mu.RUnlock()
	out := []Option{}
	prefix := kind + "/"
	for k := range c.entries {
		if slug, ok := strings.CutPrefix(k, prefix); ok {
			out = append(out, Option{Slug: slug})
		}
	}
	for i := range out {
		out[i].Name = c.nameLocked(kind, out[i].Slug)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out
}

func (c *Catalog) startingEquipment(fixed []equipCount, opts []equipChoice) StartingEquipment {
	se := StartingEquipment{Fixed: []ItemQty{}, Choices: []EquipChoice{}}
	for _, f := range fixed {
		se.Fixed = append(se.Fixed, ItemQty{f.Equipment.Index, f.Equipment.Name, f.Quantity, c.equippable(f.Equipment.Index)})
	}
	for _, ch := range opts {
		ec := EquipChoice{Desc: ch.Desc, Alternatives: []EquipAlternative{}}
		if ch.From.OptionSetType == "equipment_category" {
			// "escolha 1 símbolo sagrado": uma alternativa só, com um pick.
			pick := c.categoryPick(ch)
			ec.Alternatives = append(ec.Alternatives, EquipAlternative{
				Label: pick.Desc, Slots: []EquipSlot{{Pick: pick}},
			})
			if ec.Desc == "" {
				ec.Desc = pick.Desc
			}
		} else {
			for _, o := range ch.From.Options {
				alt := EquipAlternative{Slots: c.equipSlots(o)}
				alt.Label = slotsLabel(alt.Slots)
				ec.Alternatives = append(ec.Alternatives, alt)
			}
		}
		se.Choices = append(se.Choices, ec)
	}
	return se
}

func (c *Catalog) equipSlots(o equipOption) []EquipSlot {
	switch o.OptionType {
	case "counted_reference":
		if o.Of != nil {
			return []EquipSlot{{Item: &ItemQty{o.Of.Index, o.Of.Name, max(o.Count, 1), c.equippable(o.Of.Index)}}}
		}
	case "multiple":
		var out []EquipSlot
		for _, it := range o.Items {
			out = append(out, c.equipSlots(it)...)
		}
		return out
	case "choice":
		if o.Choice != nil {
			return []EquipSlot{{Pick: c.categoryPick(*o.Choice)}}
		}
	}
	return nil
}

// categoryPick: "uma arma marcial" → lista os itens da categoria.
func (c *Catalog) categoryPick(ch equipChoice) *EquipPick {
	p := &EquipPick{Desc: ch.Desc, Choose: max(ch.Choose, 1), Options: []Option{}}
	if p.Desc == "" && ch.From.EquipmentCategory != nil {
		p.Desc = ch.From.EquipmentCategory.Name // ex.: "Holy Symbols" (o SRD não tem desc aqui)
	}
	if cat := ch.From.EquipmentCategory; cat != nil {
		var ec struct {
			Equipment []ref `json:"equipment"`
		}
		c.get("equipment-categories", cat.Index, &ec)
		for _, e := range ec.Equipment {
			p.Options = append(p.Options, Option{e.Index, e.Name, c.equippable(e.Index)})
		}
	}
	for _, o := range ch.From.Options { // escolha explícita aninhada
		if o.Of != nil {
			p.Options = append(p.Options, Option{o.Of.Index, o.Of.Name, c.equippable(o.Of.Index)})
		}
	}
	return p
}

func slotsLabel(slots []EquipSlot) string {
	parts := []string{}
	for _, s := range slots {
		switch {
		case s.Item != nil && s.Item.Qty > 1:
			parts = append(parts, strconv.Itoa(s.Item.Qty)+"× "+s.Item.Name)
		case s.Item != nil:
			parts = append(parts, s.Item.Name)
		case s.Pick != nil:
			parts = append(parts, s.Pick.Desc)
		}
	}
	return strings.Join(parts, " + ")
}
