package rules

import (
	"fmt"
	"slices"
	"sort"
	"strings"
)

var AbilityOrder = []string{"str", "dex", "con", "int", "wis", "cha"}

// Abreviações em português, para as mensagens.
var abilityPT = map[string]string{"str": "FOR", "dex": "DES", "con": "CON", "int": "INT", "wis": "SAB", "cha": "CAR"}

// ---------- entrada: as ESCOLHAS do jogador ----------

type Abilities map[string]int // "str" -> 15

type ClassLevel struct {
	Class    string `json:"class"`    // slug, ex.: "fighter"
	Subclass string `json:"subclass"` // slug, ex.: "champion" (pode ser vazio)
	Level    int    `json:"level"`
}

type Item struct {
	Kind     string `json:"kind"` // "equipment" | "magic-items"
	Slug     string `json:"slug"`
	Name     string `json:"name,omitempty"` // nome de exibição, guardado ao adicionar
	Qty      int    `json:"qty"`
	Equipped bool   `json:"equipped"`
	Notes    string `json:"notes,omitempty"`
}

type SpellRef struct {
	Slug     string `json:"slug"`
	Prepared bool   `json:"prepared"`
}

type Sheet struct {
	Race          string       `json:"race"`
	Subrace       string       `json:"subrace"`
	Background    string       `json:"background"`
	Classes       []ClassLevel `json:"classes"`
	AbilityMethod string       `json:"abilityMethod"` // "rolled" | "point-buy" | "standard-array"
	Abilities     Abilities    `json:"abilities"`     // valores base (antes da raça)
	AbilityAdjust Abilities    `json:"abilityAdjust"` // aumentos de nível, talentos, regras da casa
	Skills        []string     `json:"skills"`        // perícias escolhidas (slug: "athletics")
	Inventory     []Item       `json:"inventory"`
	Spells        []SpellRef   `json:"spells"`
	HPMaxOverride *int         `json:"hpMaxOverride"` // quem rola PV na mesa
	ACBonus       int          `json:"acBonus"`       // itens/efeitos que o motor ainda não modela
	Choices       Choices      `json:"choices"`
}

// Choices: escolhas que a raça/classe/antecedente oferecem além das perícias.
type Choices struct {
	RaceAbilities []string `json:"raceAbilities"` // ex.: meio-elfo escolhe 2 atributos para +1
	Proficiencies []string `json:"proficiencies"` // ferramentas/instrumentos escolhidos (slugs de proficiência)
	Languages     []string `json:"languages"`     // idiomas escolhidos (slugs)
}

// ---------- saída: tudo que é CALCULADO ----------

type AbilityOut struct {
	Base   int `json:"base"`
	Racial int `json:"racial"`
	Adjust int `json:"adjust"`
	Score  int `json:"score"`
	Mod    int `json:"mod"`
}

type CheckOut struct {
	Mod        int  `json:"mod"`
	Proficient bool `json:"proficient"`
}

type SkillOut struct {
	Slug       string `json:"slug"`
	Name       string `json:"name"`
	Ability    string `json:"ability"`
	Mod        int    `json:"mod"`
	Proficient bool   `json:"proficient"`
}

type Attack struct {
	Slug        string   `json:"slug"`
	Name        string   `json:"name"`
	AttackBonus int      `json:"attackBonus"`
	Damage      string   `json:"damage"`              // "1d8+3"
	TwoHanded   string   `json:"twoHanded,omitempty"` // versátil: "1d10+3"
	DamageType  string   `json:"damageType"`
	Range       string   `json:"range"`
	Properties  []string `json:"properties"`
	Proficient  bool     `json:"proficient"`
}

type Spellcasting struct {
	Class         string      `json:"class"`
	Ability       string      `json:"ability"`
	SaveDC        int         `json:"saveDc"`
	AttackBonus   int         `json:"attackBonus"`
	CantripsKnown int         `json:"cantripsKnown"`
	Slots         map[int]int `json:"slots"` // nível do espaço -> quantidade
	// Escolha de magias (D4d). Mode: "known" (bardo, feiticeiro, patrulheiro, bruxo: lista
	// fixa), "prepared" (clérigo, druida, paladino: preparam da lista inteira da classe) ou
	// "spellbook" (mago: grimório, prepara parte dele).
	ClassSlug   string `json:"classSlug"`
	Mode        string `json:"mode"`
	MaxLevel    int    `json:"maxLevel"`    // maior círculo com espaço (0 = só truques)
	SpellsKnown int    `json:"spellsKnown"` // known: magias conhecidas; spellbook: magias no grimório
	PreparedMax int    `json:"preparedMax"` // prepared/spellbook: quantas preparar
	// Magias que a subclasse dá (domínio, juramento, patrono) já liberadas no nível atual.
	SubclassSpells []SpellName `json:"subclassSpells,omitempty"`
}

// SpellName: slug (para o link no compêndio) + nome.
type SpellName struct {
	Slug string `json:"slug"`
	Name string `json:"name"`
}

type Feature struct {
	Kind  string `json:"kind"` // onde ler a descrição: "features", "traits" ou "subclasses"
	Slug  string `json:"slug"`
	Name  string `json:"name"`
	Level int    `json:"level"`
	From  string `json:"from"` // classe/subclasse/raça
}

type Computed struct {
	Level             int                   `json:"level"`
	ProficiencyBonus  int                   `json:"proficiencyBonus"`
	Abilities         map[string]AbilityOut `json:"abilities"`
	Saves             map[string]CheckOut   `json:"saves"`
	Skills            []SkillOut            `json:"skills"`
	PassivePerception int                   `json:"passivePerception"`
	Initiative        int                   `json:"initiative"`
	Speed             int                   `json:"speed"`
	HPMax             int                   `json:"hpMax"`
	HitDice           []string              `json:"hitDice"`
	AC                int                   `json:"ac"`
	ACSource          string                `json:"acSource"`
	Attacks           []Attack              `json:"attacks"`
	Spellcasting      []Spellcasting        `json:"spellcasting"`
	Proficiencies     []string              `json:"proficiencies"`
	Languages         []string              `json:"languages"`
	Features          []Feature             `json:"features"`
	Spells            []SpellOut            `json:"spells"` // as magias da ficha, resolvidas no compêndio
	Carry             Carry                 `json:"carry"`
	Warnings          []string              `json:"warnings"`
}

// Carry: peso carregado (lb) e capacidade (Força × 15, Livro do Jogador).
// ItemWeights acompanha a ordem do inventário da ficha: peso da linha (já × qtd);
// null quando o compêndio não diz (itens mágicos, itens sem peso).
type Carry struct {
	Weight      float64    `json:"weight"`
	Capacity    int        `json:"capacity"`
	ItemWeights []*float64 `json:"itemWeights"`
}

func Mod(score int) int {
	// floor((score-10)/2), inclusive para negativos (8 → -1, 9 → -1)
	d := score - 10
	if d < 0 {
		return (d - 1) / 2
	}
	return d / 2
}

func ProficiencyBonus(level int) int { return 2 + (level-1)/4 }

// Compute calcula a ficha. Nunca falha: problemas viram Warnings (ADR 0013:
// "avisar, não bloquear").
func (c *Catalog) Compute(s Sheet) Computed {
	out := Computed{
		Abilities: map[string]AbilityOut{}, Saves: map[string]CheckOut{},
		Skills: []SkillOut{}, Attacks: []Attack{}, Spellcasting: []Spellcasting{},
		Proficiencies: []string{}, Languages: []string{}, Features: []Feature{}, Spells: []SpellOut{},
		Warnings: []string{}, HitDice: []string{},
	}
	warn := func(f string, a ...any) { out.Warnings = append(out.Warnings, fmt.Sprintf(f, a...)) }

	// ----- nível -----
	for _, cl := range s.Classes {
		out.Level += cl.Level
	}
	if len(s.Classes) == 0 {
		warn("escolha uma classe")
	}
	if out.Level < 1 || out.Level > 20 {
		warn("nível total %d fora de 1–20", out.Level)
	}
	lvl := max(1, min(out.Level, 20))
	out.ProficiencyBonus = ProficiencyBonus(lvl)
	pb := out.ProficiencyBonus

	// ----- raça e sub-raça -----
	var race, sub raceData
	hasRace := c.get("races", s.Race, &race)
	if s.Race != "" && !hasRace {
		warn("raça %q não encontrada no compêndio", s.Race)
	}
	hasSub := c.get("subraces", s.Subrace, &sub)
	if s.Subrace != "" && !hasSub {
		warn("sub-raça %q não encontrada no compêndio", s.Subrace)
	}
	if hasSub && sub.Race != nil && sub.Race.Index != s.Race {
		warn("a sub-raça %s não pertence à raça escolhida", sub.Name)
	}
	out.Speed = race.Speed
	if hasSub && sub.Speed > 0 { // sub-raça mais rápida (ex.: Sylvan Elf, 35 ft)
		out.Speed = sub.Speed
	}

	// ----- atributos -----
	racial := map[string]int{}
	for _, b := range append(race.AbilityBonuses, sub.AbilityBonuses...) {
		racial[b.AbilityScore.Index] += b.Bonus
	}
	// Bônus raciais à escolha (ex.: meio-elfo: +1 em dois atributos).
	if opt := race.AbilityBonusOptions; opt != nil {
		allowed := map[string]int{}
		for _, o := range opt.From.Options {
			allowed[o.AbilityScore.Index] = o.Bonus
		}
		for _, a := range s.Choices.RaceAbilities {
			if b, ok := allowed[a]; ok {
				racial[a] += b
			} else {
				warn("%s não pode receber o bônus racial de %s", abilityPT[a], race.Name)
			}
		}
		if len(s.Choices.RaceAbilities) != opt.Choose {
			warn("%s: escolha %d atributos para o bônus racial", race.Name, opt.Choose)
		}
	} else if len(s.Choices.RaceAbilities) > 0 && hasRace {
		warn("%s não tem bônus de atributo à escolha", race.Name)
	}
	c.validateAbilityMethod(s, warn)
	for _, a := range AbilityOrder {
		base := s.Abilities[a]
		score := base + racial[a] + s.AbilityAdjust[a]
		if score > 20 {
			warn("%s final %d passa de 20", abilityPT[a], score)
		}
		out.Abilities[a] = AbilityOut{base, racial[a], s.AbilityAdjust[a], score, Mod(score)}
	}
	mod := func(a string) int { return out.Abilities[a].Mod }

	// ----- proficiências (classe + traços de raça + antecedente) -----
	profs := map[string]bool{} // slugs de proficiência
	refs := map[string]bool{}  // o que elas cobrem (equipamento ou categoria)
	addProf := func(slug string) {
		if profs[slug] {
			return
		}
		profs[slug] = true
		var p proficiencyData
		if c.get("proficiencies", slug, &p) {
			refs[p.Reference.Index] = true
			if p.Type != "Skills" && p.Type != "Saving Throws" {
				out.Proficiencies = append(out.Proficiencies, p.Name)
			}
		}
	}
	extraSkillChoices := 0
	var traitRefs []ref
	traitRefs = append(traitRefs, race.Traits...)
	traitRefs = append(traitRefs, sub.RacialTraits...)
	for _, t := range traitRefs {
		var td traitData
		if !c.get("traits", t.Index, &td) {
			continue
		}
		out.Features = append(out.Features, Feature{"traits", t.Index, td.Name, 1, "raça"})
		for _, p := range td.Proficiencies {
			addProf(p.Index)
		}
		if ch := td.ProficiencyChoice; ch != nil && isSkillChoice(*ch) {
			extraSkillChoices += ch.Choose
		}
	}
	for _, l := range race.Languages {
		out.Languages = append(out.Languages, l.Name)
	}
	var bg backgroundData
	if c.get("backgrounds", s.Background, &bg) {
		for _, p := range bg.StartingProficiencies {
			addProf(p.Index)
		}
	} else if s.Background != "" {
		warn("antecedente %q não encontrado no compêndio", s.Background)
	}
	// Escolhas de ferramentas/instrumentos e idiomas.
	for _, p := range s.Choices.Proficiencies {
		var pd proficiencyData
		if !c.get("proficiencies", p, &pd) {
			warn("proficiência %q não encontrada no compêndio", p)
			continue
		}
		addProf(p)
	}
	langChoices := 0
	for _, lo := range []*choice{race.LanguageOptions, bg.LanguageOptions} {
		if lo != nil {
			langChoices += lo.Choose
		}
	}
	for _, l := range s.Choices.Languages {
		out.Languages = append(out.Languages, c.Name("languages", l))
	}
	if len(s.Choices.Languages) > langChoices {
		warn("%d idiomas escolhidos; a regra permite %d", len(s.Choices.Languages), langChoices)
	}
	// Perícias que já vieram de raça/antecedente não gastam escolha.
	granted := map[string]bool{}
	for p := range profs {
		if after, ok := strings.CutPrefix(p, "skill-"); ok {
			granted[after] = true
		}
	}

	// ----- classes: PV, salvaguardas, perícias, recursos, magia -----
	var hp int
	for i, cl := range s.Classes {
		var cd classData
		if !c.get("classes", cl.Class, &cd) {
			warn("classe %q não encontrada no compêndio", cl.Class)
			continue
		}
		if cl.Level < 1 {
			warn("%s com nível %d", cd.Name, cl.Level)
			continue
		}
		out.HitDice = append(out.HitDice, fmt.Sprintf("%dd%d", cl.Level, cd.HitDie))
		for l := 1; l <= cl.Level; l++ {
			if i == 0 && l == 1 {
				hp += cd.HitDie // 1º nível do personagem: dado de vida cheio
			} else {
				hp += cd.HitDie/2 + 1 // demais níveis: média fixa (regra opcional do livro)
			}
		}
		if i == 0 { // salvaguardas e proficiências completas vêm da 1ª classe
			for _, st := range cd.SavingThrows {
				out.Saves[st.Index] = CheckOut{Proficient: true}
			}
			for _, p := range cd.Proficiencies {
				addProf(p.Index)
			}
			allowed := map[string]bool{}
			choose := 0
			for _, ch := range cd.ProficiencyChoice {
				if isSkillChoice(ch) {
					choose += ch.Choose
					for _, o := range ch.From.Options {
						allowed[strings.TrimPrefix(o.Item.Index, "skill-")] = true
					}
				}
			}
			extra := 0
			for _, sk := range s.Skills {
				if granted[sk] {
					continue
				}
				extra++
				if !allowed[sk] && extraSkillChoices == 0 {
					warn("a perícia %s não está na lista da classe %s", sk, cd.Name)
				}
			}
			if extra > choose+extraSkillChoices {
				warn("%d perícias escolhidas; a regra permite %d", extra, choose+extraSkillChoices)
			}
		} else {
			warn("multiclasse: proficiências da classe %s não são aplicadas automaticamente", cd.Name)
		}

		// recursos por nível (classe e subclasse)
		c.collectFeatures(cl.Class, cl.Level, cd.Name, &out)
		var subSpells []SpellName
		if cl.Subclass != "" {
			var sc struct {
				Name string `json:"name"`
				// Subclasses da mesa/pacotes guardam os recursos junto (no SRD ficam em "levels").
				Features []struct {
					Level int    `json:"level"`
					Name  string `json:"name"`
				} `json:"features"`
				// Proficiências que a subclasse dá (ex.: armadura pesada de um domínio).
				Proficiencies []ref `json:"proficiencies"`
				// Magias de domínio/juramento/patrono, liberadas por nível da classe.
				Spells []struct {
					Prerequisites []struct {
						Index string `json:"index"` // "cleric-3"
					} `json:"prerequisites"`
					Spell ref `json:"spell"`
				} `json:"spells"`
			}
			if c.get("subclasses", cl.Subclass, &sc) {
				c.collectFeatures(cl.Subclass, cl.Level, sc.Name, &out)
				for _, f := range sc.Features {
					if f.Level <= cl.Level {
						out.Features = append(out.Features, Feature{"subclasses", cl.Subclass, f.Name, f.Level, sc.Name})
					}
				}
				for _, p := range sc.Proficiencies {
					addProf(p.Index)
				}
				for _, sp := range sc.Spells {
					if spellUnlocked(sp.Prerequisites, cl.Class, cl.Level) {
						subSpells = append(subSpells, SpellName{sp.Spell.Index, sp.Spell.Name})
					}
				}
			} else {
				warn("subclasse %q não encontrada no compêndio", cl.Subclass)
			}
		}

		// magia: espaços vêm da tabela de nível da classe
		if cd.Spellcasting != nil {
			var ld levelData
			if c.get("levels", fmt.Sprintf("%s-%d", cl.Class, cl.Level), &ld) && ld.Spellcasting != nil {
				ab := cd.Spellcasting.Ability.Index
				sp := Spellcasting{
					Class: cd.Name, Ability: ab,
					SaveDC:         8 + pb + mod(ab),
					AttackBonus:    pb + mod(ab),
					CantripsKnown:  ld.Spellcasting["cantrips_known"],
					Slots:          map[int]int{},
					SubclassSpells: subSpells,
				}
				for n := 1; n <= 9; n++ {
					if v := ld.Spellcasting[fmt.Sprintf("spell_slots_level_%d", n)]; v > 0 {
						sp.Slots[n] = v
						sp.MaxLevel = n
					}
				}
				spellLimits(&sp, cl.Class, cl.Level, ld.Spellcasting["spells_known"], mod(ab))
				out.Spellcasting = append(out.Spellcasting, sp)
			}
		}
	}
	if len(out.Spellcasting) > 1 {
		warn("multiclasse conjuradora: some os espaços pela tabela de multiclasse do livro")
	}
	c.computeSpells(s, &out, warn)
	hp += mod("con") * lvl
	if hp < lvl {
		hp = lvl // no mínimo 1 PV por nível
	}
	out.HPMax = hp
	if s.HPMaxOverride != nil {
		out.HPMax = *s.HPMaxOverride
	}

	// ----- salvaguardas e perícias -----
	for _, a := range AbilityOrder {
		sv := out.Saves[a]
		sv.Mod = mod(a)
		if sv.Proficient {
			sv.Mod += pb
		}
		out.Saves[a] = sv
	}
	chosen := map[string]bool{}
	for _, sk := range s.Skills {
		chosen[sk] = true
	}
	for _, slug := range c.skillSlugs() {
		var sd skillData
		c.get("skills", slug, &sd)
		ab := sd.AbilityScore.Index
		prof := chosen[slug] || granted[slug]
		m := mod(ab)
		if prof {
			m += pb
		}
		out.Skills = append(out.Skills, SkillOut{slug, sd.Name, ab, m, prof})
		if slug == "perception" {
			out.PassivePerception = 10 + m
		}
	}
	out.Initiative = mod("dex")

	// ----- inventário: CA e ataques -----
	c.computeEquipment(s, refs, &out, warn)

	sort.Strings(out.Proficiencies)
	out.Proficiencies = slices.Compact(out.Proficiencies)
	return out
}

func isSkillChoice(ch choice) bool {
	if len(ch.From.Options) == 0 {
		return false
	}
	return strings.HasPrefix(ch.From.Options[0].Item.Index, "skill-")
}

// spellUnlocked: a magia de subclasse exige "classe-N" e o personagem tem nível >= N?
func spellUnlocked(prereqs []struct {
	Index string `json:"index"`
}, class string, level int) bool {
	for _, p := range prereqs {
		var n int
		if _, err := fmt.Sscanf(strings.TrimPrefix(p.Index, class+"-"), "%d", &n); err != nil || !strings.HasPrefix(p.Index, class+"-") || n > level {
			return false
		}
	}
	return true
}

func (c *Catalog) collectFeatures(owner string, upTo int, from string, out *Computed) {
	for l := 1; l <= upTo; l++ {
		var ld levelData
		if !c.get("levels", fmt.Sprintf("%s-%d", owner, l), &ld) {
			continue
		}
		for _, f := range ld.Features {
			out.Features = append(out.Features, Feature{"features", f.Index, f.Name, l, from})
		}
	}
}

// Custos da compra de pontos (Livro do Jogador: 27 pontos, valores de 8 a 15).
var pointBuyCost = map[int]int{8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9}

func (c *Catalog) validateAbilityMethod(s Sheet, warn func(string, ...any)) {
	vals := make([]int, 0, 6)
	missing := []string{}
	for _, a := range AbilityOrder {
		v, ok := s.Abilities[a]
		if !ok {
			missing = append(missing, abilityPT[a])
		}
		vals = append(vals, v)
	}
	if len(missing) > 0 {
		warn("atributos sem valor: %s", strings.Join(missing, ", "))
		return // sem os seis valores não dá para validar o método
	}
	switch s.AbilityMethod {
	case "point-buy":
		total := 0
		for _, v := range vals {
			cost, ok := pointBuyCost[v]
			if !ok {
				warn("compra de pontos: valores base devem ficar entre 8 e 15 (encontrado %d)", v)
				return
			}
			total += cost
		}
		if total > 27 {
			warn("compra de pontos: %d de 27 pontos usados", total)
		}
	case "standard-array":
		sorted := slices.Clone(vals)
		slices.Sort(sorted)
		if !slices.Equal(sorted, []int{8, 10, 12, 13, 14, 15}) {
			warn("conjunto padrão: use exatamente 15, 14, 13, 12, 10 e 8")
		}
	case "rolled":
		for _, v := range vals {
			if v < 3 || v > 18 {
				warn("rolagem (4d6, descarta o menor) vai de 3 a 18; encontrado %d", v)
				return
			}
		}
	default:
		warn("método de atributos %q desconhecido", s.AbilityMethod)
	}
}

func (c *Catalog) computeEquipment(s Sheet, refs map[string]bool, out *Computed, warn func(string, ...any)) {
	mod := func(a string) int { return out.Abilities[a].Mod }
	pb := out.ProficiencyBonus
	armorProf := func(cat string) bool {
		return refs["armor"] || refs[strings.ToLower(cat)+"-armor"]
	}

	var armor *equipmentData
	shield := false
	out.Carry = Carry{Capacity: out.Abilities["str"].Score * 15, ItemWeights: make([]*float64, len(s.Inventory))}
	for i, it := range s.Inventory {
		if it.Kind != "equipment" {
			continue // itens mágicos: só descrição por enquanto
		}
		var e equipmentData
		if !c.get("equipment", it.Slug, &e) {
			warn("item %q não encontrado no compêndio", it.Slug)
			continue
		}
		if e.Weight > 0 {
			qty := it.Qty
			if qty < 1 {
				qty = 1
			}
			w := e.Weight * float64(qty)
			out.Carry.ItemWeights[i] = &w
			out.Carry.Weight += w
		}
		if !it.Equipped {
			continue
		}
		switch {
		case e.ArmorCategory == "Shield":
			shield = true
			if !refs["shield"] {
				warn("sem proficiência em escudos")
			}
		case e.ArmorClass != nil:
			if armor != nil {
				warn("mais de uma armadura equipada; usando %s", armor.Name)
				continue
			}
			armor = &e
			if !armorProf(e.ArmorCategory) {
				warn("sem proficiência em armadura %s (%s)", armorCategoryPT[e.ArmorCategory], e.Name)
			}
		case e.WeaponCategory != "" && e.Damage != nil:
			out.Attacks = append(out.Attacks, weaponAttack(it.Slug, e, refs, mod, pb))
		}
	}

	if armor == nil {
		out.AC = 10 + mod("dex")
		out.ACSource = "sem armadura (10 + DES)"
	} else {
		out.AC = armor.ArmorClass.Base
		out.ACSource = armor.Name
		if armor.ArmorClass.DexBonus {
			d := mod("dex")
			if armor.ArmorClass.MaxBonus != nil && d > *armor.ArmorClass.MaxBonus {
				d = *armor.ArmorClass.MaxBonus
			}
			out.AC += d
		}
	}
	if shield {
		out.AC += 2
		out.ACSource += " + escudo"
	}
	if s.ACBonus != 0 {
		out.AC += s.ACBonus
		out.ACSource += fmt.Sprintf(" %+d", s.ACBonus)
	}
}

var armorCategoryPT = map[string]string{"Light": "leve", "Medium": "média", "Heavy": "pesada"}

func weaponAttack(slug string, e equipmentData, refs map[string]bool, mod func(string) int, pb int) Attack {
	props := []string{}
	finesse := false
	for _, p := range e.Properties {
		props = append(props, p.Name)
		if p.Index == "finesse" {
			finesse = true
		}
	}
	// Distância usa DES; acuidade escolhe o melhor entre FOR e DES; o resto usa FOR.
	m := mod("str")
	if e.WeaponRange == "Ranged" {
		m = mod("dex")
	} else if finesse {
		m = max(mod("str"), mod("dex"))
	}
	// Proficiente se tiver a categoria ("simple-weapons") ou a arma específica.
	cat := strings.ToLower(e.WeaponCategory) + "-weapons"
	prof := refs[cat] || refs[slug]
	bonus := m
	if prof {
		bonus += pb
	}
	a := Attack{
		Slug: slug, Name: e.Name, AttackBonus: bonus,
		Damage: dice(e.Damage.Dice, m), DamageType: e.Damage.Type.Name,
		Properties: props, Proficient: prof,
	}
	if e.TwoHandedDamage != nil {
		a.TwoHanded = dice(e.TwoHandedDamage.Dice, m)
	}
	if e.Range != nil {
		a.Range = fmt.Sprintf("%d ft", e.Range.Normal)
		if e.Range.Long > 0 {
			a.Range = fmt.Sprintf("%d/%d ft", e.Range.Normal, e.Range.Long)
		}
	}
	return a
}

func dice(d string, m int) string {
	if m == 0 {
		return d
	}
	return fmt.Sprintf("%s%+d", d, m)
}
