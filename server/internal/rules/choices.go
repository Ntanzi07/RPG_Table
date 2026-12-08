package rules

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
)

// Escolhas que os recursos da classe, da subclasse e da raça pedem (ADR 0038):
// inimigo favorito, estilo de luta, especialização, metamagia, invocações, aumento
// de atributo… Saem dos DADOS (campo feature_specific do SRD). A ficha guarda só o
// que o jogador marcou: choices.features["favored-enemy-1-type"] = ["fey"].

// Tipos de escolha: o front decide como desenhar, o motor decide o efeito.
const (
	choiceFeature    = "feature"    // um sub-recurso (estilo de luta, metamagia, pacto…)
	choiceInvocation = "invocation" // cresce com o nível; dá para trocar ao subir
	choiceExpertise  = "expertise"  // perícia com o dobro da proficiência
	choiceEnemy      = "enemy"
	choiceTerrain    = "terrain"
	choiceHumanoid   = "humanoid" // inimigo favorito "humanoids": duas raças
	choiceLanguage   = "language"
	choiceAbility    = "ability" // +1 em dois (ou +2 em um), ou um talento
	choiceSpell      = "spell"
	choiceSkill      = "skill"       // proficiência numa perícia ("skill-nature")
	choiceProf       = "proficiency" // arma ou ferramenta
	choiceIncrease   = "increase"    // +1 num atributo (talento)
)

// FeatPrefix marca um talento dentro de uma escolha de atributo: "feat:grappler".
const FeatPrefix = "feat:"

type FeatureChoice struct {
	Key      string         `json:"key"`  // chave em choices.features
	Type     string         `json:"type"` // ver constantes acima
	Kind     string         `json:"kind"` // onde está o texto do recurso ("features" | "traits")
	Slug     string         `json:"slug"`
	Name     string         `json:"name"`
	From     string         `json:"from"`
	Class    string         `json:"class"` // vazio = raça
	Level    int            `json:"level"` // nível da classe em que aparece
	Choose   int            `json:"choose"`
	Optional bool           `json:"optional,omitempty"` // não vira pendência
	Done     bool           `json:"done"`
	Picked   []PickedOption `json:"picked"`
	Options  []ChoiceOption `json:"options"`
	Spells   *SpellFilter   `json:"spells,omitempty"` // a lista é grande: o front busca no compêndio

	granted bool // magia que vem com o recurso (fora do limite da classe)
	counts  bool // segredos mágicos: já estão dentro das "magias conhecidas" da tabela
	double  bool // perícia que já vem com o dobro da proficiência
	save    bool // o atributo escolhido ganha proficiência na salvaguarda
	owner   string
}

// dataChoice: escolha escrita junto do recurso (subclasse) ou do talento, nos pacotes
// próprios e na mesa (ADR 0041). Sem options: todas as perícias, idiomas ou atributos.
type dataChoice struct {
	Key      string       `json:"key"` // única dentro da subclasse ou do talento
	Type     string       `json:"type"`
	Name     string       `json:"name"` // vazio = o nome do recurso
	Choose   int          `json:"choose"`
	ChooseAt map[int]int  `json:"choose_at"` // nível da classe → total a partir dele
	Double   bool         `json:"double"`
	Save     bool         `json:"save"`
	Spells   *SpellFilter `json:"spells"`
	Options  []struct {
		Index string `json:"index"`
		Name  string `json:"name"`
		Desc  string `json:"desc"`
		Level int    `json:"level"` // nível de classe que a opção pede
	} `json:"options"`
}

// inlineFeature: recurso guardado dentro da subclasse (no SRD eles ficam em "levels").
type inlineFeature struct {
	Level   int          `json:"level"`
	Name    string       `json:"name"`
	Desc    any          `json:"desc"`
	Choices []dataChoice `json:"choices"`
}

// featData: o que um talento muda na ficha. O resto é texto.
type featData struct {
	Name           string         `json:"name"`
	AbilityBonuses []abilityBonus `json:"ability_bonuses"`
	Proficiencies  []ref          `json:"proficiencies"`
	Choices        []dataChoice   `json:"choices"`
	Effects        struct {
		HPPerLevel int `json:"hp_per_level"`
		Initiative int `json:"initiative"`
		Speed      int `json:"speed"`
		Passive    int `json:"passive"`
	} `json:"effects"`
}

// pickedFeat: o talento marcado numa escolha de atributo ("" = nenhum).
func pickedFeat(picks []string) string {
	if len(picks) > 0 {
		if f, ok := strings.CutPrefix(picks[0], FeatPrefix); ok {
			return f
		}
	}
	return ""
}

func (c *Catalog) dataChoices(list []FeatureChoice, base FeatureChoice, choices []dataChoice, level int) []FeatureChoice {
	for _, d := range choices {
		ch := base
		ch.owner = base.Name
		ch.Key, ch.Type, ch.Choose, ch.double, ch.save = base.Key+"/"+d.Key, d.Type, d.Choose, d.Double, d.Save
		if d.Name != "" {
			ch.Name = d.Name
		}
		for from, n := range d.ChooseAt {
			if level >= from {
				ch.Choose = max(ch.Choose, n)
			}
		}
		ch.Options = nil
		for _, o := range d.Options {
			opt := ChoiceOption{Slug: o.Index, Name: o.Name, Desc: o.Desc}
			if level < o.Level {
				opt.Blocked = fmt.Sprintf("pede o %dº nível", o.Level)
			}
			ch.Options = append(ch.Options, opt)
		}
		switch {
		case d.Type == choiceSpell:
			ch.Spells, ch.granted = d.Spells, true
		case d.Type == choiceSkill && len(d.Options) == 0:
			for _, o := range c.allOf("skills") {
				ch.Options = append(ch.Options, ChoiceOption{Slug: "skill-" + o.Slug, Name: o.Name})
			}
		}
		list = append(list, ch)
	}
	return list
}

type PickedOption struct {
	Kind string `json:"kind,omitempty"` // entrada do compêndio, se houver
	Slug string `json:"slug"`
	Name string `json:"name"`
}

type ChoiceOption struct {
	Kind string `json:"kind,omitempty"`
	Slug string `json:"slug"`
	Name string `json:"name"`
	Desc string `json:"desc,omitempty"`
	// Blocked: por que não dá para marcar ("pede o 5º nível"). Se já estava marcada, vira aviso.
	Blocked string `json:"blocked,omitempty"`
}

// SpellFilter: quais magias valem. Class vazio = de qualquer classe.
type SpellFilter struct {
	Class string `json:"class"`
	Min   int    `json:"min"`
	Max   int    `json:"max"`
}

// Escolhas de magia que o SRD só conta no texto do recurso.
type spellChoice struct {
	suffix   string // quando o mesmo recurso pede mais de uma
	choose   int
	class    string
	min, max int  // max -1 = até o maior círculo da classe
	counts   bool // entra nas magias conhecidas
	book     bool // sai do grimório (não é magia a mais)
}

var spellChoices = map[string][]spellChoice{
	"magical-secrets-1":          {{choose: 2, max: -1, counts: true}},
	"magical-secrets-2":          {{choose: 2, max: -1, counts: true}},
	"magical-secrets-3":          {{choose: 2, max: -1, counts: true}},
	"additional-magical-secrets": {{choose: 2, max: -1}},
	"bonus-cantrip":              {{choose: 1, class: "druid"}},
	"pact-of-the-tome":           {{choose: 3}},
	"mystic-arcanum-6th-level":   {{choose: 1, class: "warlock", min: 6, max: 6}},
	"mystic-arcanum-7th-level":   {{choose: 1, class: "warlock", min: 7, max: 7}},
	"mystic-arcanum-8th-level":   {{choose: 1, class: "warlock", min: 8, max: 8}},
	"mystic-arcanum-9th-level":   {{choose: 1, class: "warlock", min: 9, max: 9}},
	"spell-mastery": {
		{suffix: "/1", choose: 1, class: "wizard", min: 1, max: 1, book: true},
		{suffix: "/2", choose: 1, class: "wizard", min: 2, max: 2, book: true},
	},
	"signature-spell": {{choose: 2, class: "wizard", min: 3, max: 3, book: true}},
}

// Recursos com escolha que existem em "features" mas faltam na tabela "levels" do SRD.
var missingFeatures = map[string]struct {
	level int
	slug  string
}{"land": {2, "circle-of-the-land"}}

// Raças para o inimigo favorito "humanoids" (o texto pede duas).
var humanoids = []string{
	"Bugbears", "Dragonborn", "Dwarves", "Elves", "Gnolls", "Gnomes", "Goblins", "Halflings",
	"Hobgoblins", "Humans", "Kobolds", "Lizardfolk", "Merfolk", "Orcs", "Sahuagin", "Tieflings",
}

type featureData struct {
	Name          string `json:"name"`
	Level         int    `json:"level"`
	Desc          any    `json:"desc"`
	Prerequisites []struct {
		Type    string `json:"type"`
		Level   int    `json:"level"`
		Feature string `json:"feature"` // "/api/2014/features/pact-of-the-tome"
		Spell   string `json:"spell"`
	} `json:"prerequisites"`
	Specific struct {
		Subfeature  *optionSet `json:"subfeature_options"`
		Expertise   *optionSet `json:"expertise_options"`
		Enemy       *optionSet `json:"enemy_type_options"`
		Terrain     *optionSet `json:"terrain_type_options"`
		Invocations []ref      `json:"invocations"`
	} `json:"feature_specific"`
}

// optionSet: cada opção é um texto ("fey"), uma referência ou uma escolha dentro da
// escolha (ladino: 2 perícias, ou 1 perícia + ferramentas de ladrão).
type optionSet struct {
	Choose int `json:"choose"`
	From   struct {
		Options []json.RawMessage `json:"options"`
	} `json:"from"`
}

// flatten abre as aninhadas: devolve as opções (sem repetir) e quantas marcar.
func (o optionSet) flatten() ([]ref, int) {
	out, choose := []ref{}, o.Choose
	add := func(r ref) {
		if r.Index != "" && !slices.ContainsFunc(out, func(x ref) bool { return x.Index == r.Index }) {
			out = append(out, r)
		}
	}
	for _, raw := range o.From.Options {
		var text string
		if json.Unmarshal(raw, &text) == nil {
			add(ref{Index: text, Name: strings.ToUpper(text[:1]) + text[1:]})
			continue
		}
		var v struct {
			Item   ref        `json:"item"`
			Choice *optionSet `json:"choice"`
			Items  []struct {
				Item   ref        `json:"item"`
				Choice *optionSet `json:"choice"`
			} `json:"items"`
		}
		if json.Unmarshal(raw, &v) != nil {
			continue
		}
		add(v.Item)
		if v.Choice != nil {
			list, n := v.Choice.flatten()
			choose = max(choose, n)
			for _, r := range list {
				add(r)
			}
		}
		for _, it := range v.Items {
			add(it.Item)
			if it.Choice != nil {
				list, _ := it.Choice.flatten()
				for _, r := range list {
					add(r)
				}
			}
		}
	}
	return out, choose
}

// "Fighting Style: Archery" → "Archery" (o nome do recurso já está no título).
func shortName(n string) string {
	if _, after, ok := strings.Cut(n, ": "); ok {
		return after
	}
	return n
}

func lastPart(url string) string { return url[strings.LastIndex(url, "/")+1:] }

func (c *Catalog) entryOption(kind string, r ref) ChoiceOption {
	var d featureData
	c.get(kind, r.Index, &d)
	return ChoiceOption{Kind: kind, Slug: r.Index, Name: shortName(r.Name), Desc: descText(d.Desc)}
}

// featureChoices lista tudo que esta ficha tem para escolher, com o que já foi marcado.
// As opções que dependem do resto da ficha (perícias, idiomas) entram em finishChoices.
func (c *Catalog) featureChoices(s Sheet, race, sub raceData) []FeatureChoice {
	list := []FeatureChoice{}
	picks := s.Choices.Features
	for i, traits := range [][]ref{race.Traits, sub.RacialTraits} {
		for _, t := range traits {
			list = c.traitChoice(list, t.Index, i == 1 && race.LanguageOptions == nil)
		}
	}
	for _, cl := range s.Classes {
		var cd classData
		if cl.Level < 1 || !c.get("classes", cl.Class, &cd) {
			continue
		}
		owners := []struct{ slug, name string }{{cl.Class, cd.Name}}
		if cl.Subclass != "" {
			owners = append(owners, struct{ slug, name string }{cl.Subclass, c.Name("subclasses", cl.Subclass)})
		}
		for l := 1; l <= min(cl.Level, 20); l++ {
			for _, o := range owners {
				var ld levelData
				c.get("levels", fmt.Sprintf("%s-%d", o.slug, l), &ld)
				if m, ok := missingFeatures[o.slug]; ok && m.level == l {
					ld.Features = append(ld.Features, ref{Index: m.slug})
				}
				for _, f := range ld.Features {
					base := FeatureChoice{Key: f.Index, Kind: "features", Slug: f.Index, From: o.name, Class: cl.Class, Level: l}
					list = c.classChoice(list, base, cl, s, picks)
				}
				if o.slug != cl.Subclass {
					continue
				}
				var sc struct {
					Features []inlineFeature `json:"features"`
				}
				c.get("subclasses", o.slug, &sc)
				for _, f := range sc.Features {
					if f.Level == l {
						base := FeatureChoice{Key: o.slug, Kind: "subclasses", Slug: o.slug, Name: f.Name, From: o.name, Class: cl.Class, Level: l}
						list = c.dataChoices(list, base, f.Choices, cl.Level)
					}
				}
			}
		}
	}
	return list
}

func (c *Catalog) traitChoice(list []FeatureChoice, slug string, extraLanguage bool) []FeatureChoice {
	var td struct {
		Name     string `json:"name"`
		Language *struct {
			Choose int `json:"choose"`
		} `json:"language_options"`
		Specific struct {
			Subtrait *optionSet `json:"subtrait_options"`
			Spell    *optionSet `json:"spell_options"`
		} `json:"trait_specific"`
	}
	if !c.get("traits", slug, &td) {
		return list
	}
	ch := FeatureChoice{Key: slug, Kind: "traits", Slug: slug, Name: td.Name, From: "raça", Level: 1}
	add := func(set *optionSet, kind, typ string) {
		refs, n := set.flatten()
		ch.Type, ch.Choose = typ, n
		for _, r := range refs {
			ch.Options = append(ch.Options, c.entryOption(kind, r))
		}
		list = append(list, ch)
	}
	switch {
	case td.Specific.Subtrait != nil:
		add(td.Specific.Subtrait, "traits", choiceFeature)
	case td.Specific.Spell != nil:
		add(td.Specific.Spell, "spells", choiceSpell)
	case td.Language != nil && extraLanguage: // na raça o idioma já é perguntado com os outros
		ch.Type, ch.Choose = choiceLanguage, td.Language.Choose
		list = append(list, ch)
	}
	return list
}

func (c *Catalog) classChoice(list []FeatureChoice, base FeatureChoice, cl ClassLevel, s Sheet, picks map[string][]string) []FeatureChoice {
	var fd featureData
	if !c.get("features", base.Slug, &fd) {
		return list
	}
	base.Name = fd.Name
	add := func(typ string, set *optionSet, kind string) FeatureChoice {
		ch := base
		refs, n := set.flatten()
		ch.Type, ch.Choose = typ, n
		for _, r := range refs {
			if kind == "" {
				ch.Options = append(ch.Options, ChoiceOption{Slug: r.Index, Name: shortName(r.Name)})
			} else {
				ch.Options = append(ch.Options, c.entryOption(kind, r))
			}
		}
		list = append(list, ch)
		return ch
	}
	sp := fd.Specific
	switch {
	case strings.Contains(base.Slug, "ability-score-improvement"):
		ch := base
		ch.Type, ch.Choose = choiceAbility, 2
		for _, a := range AbilityOrder {
			ch.Options = append(ch.Options, ChoiceOption{Slug: a, Name: abilityPT[a]})
		}
		list = append(list, ch)
		// O talento marcado pode pedir outra coisa (três perícias, um truque…).
		var fe featData
		if slug := pickedFeat(picks[ch.Key]); slug != "" && c.get("feats", slug, &fe) {
			next := FeatureChoice{Key: ch.Key + "/" + slug, Kind: "feats", Slug: slug, Name: fe.Name, From: "talento", Class: base.Class, Level: base.Level}
			list = c.dataChoices(list, next, fe.Choices, cl.Level)
		}
	case sp.Subfeature != nil:
		ch := add(choiceFeature, sp.Subfeature, "features")
		// A opção marcada pode pedir outra coisa (Pacto do Tomo: três truques).
		for _, p := range picks[ch.Key] {
			if slices.ContainsFunc(ch.Options, func(o ChoiceOption) bool { return o.Slug == p }) {
				next := base
				next.Key, next.Slug, next.Name = p, p, c.Name("features", p)
				list = c.spellChoice(list, next, cl, s)
			}
		}
	case sp.Expertise != nil:
		add(choiceExpertise, sp.Expertise, "")
	case sp.Enemy != nil:
		add(choiceEnemy, sp.Enemy, "")
		if slices.Contains(picks[base.Key], "humanoids") {
			ch := base
			ch.Key, ch.Name, ch.Type, ch.Choose = base.Key+"/humanoids", fd.Name+": humanoids", choiceHumanoid, 2
			for _, h := range humanoids {
				ch.Options = append(ch.Options, ChoiceOption{Slug: strings.ToLower(h), Name: h})
			}
			list = append(list, ch)
		}
		ch := base
		ch.Key, ch.Name, ch.Type, ch.Choose, ch.Optional = base.Key+"/language", fd.Name+": language", choiceLanguage, 1, true
		list = append(list, ch)
	case sp.Terrain != nil:
		add(choiceTerrain, sp.Terrain, "")
	case len(sp.Invocations) > 0:
		ch := base
		ch.Type = choiceInvocation
		var ld struct {
			Specific struct {
				Known int `json:"invocations_known"`
			} `json:"class_specific"`
		}
		c.get("levels", fmt.Sprintf("%s-%d", cl.Class, cl.Level), &ld)
		ch.Choose = ld.Specific.Known
		for _, r := range sp.Invocations {
			o := c.entryOption("features", r)
			o.Blocked = c.missingPrerequisite(r.Index, cl, s)
			ch.Options = append(ch.Options, o)
		}
		list = append(list, ch)
	default:
		list = c.spellChoice(list, base, cl, s)
	}
	return list
}

func (c *Catalog) missingPrerequisite(feature string, cl ClassLevel, s Sheet) string {
	var fd featureData
	c.get("features", feature, &fd)
	for _, p := range fd.Prerequisites {
		switch p.Type {
		case "level":
			if cl.Level < p.Level {
				return fmt.Sprintf("pede o %dº nível", p.Level)
			}
		case "feature":
			slug := lastPart(p.Feature)
			if !slices.Contains(s.Choices.Features["pact-boon"], slug) {
				return "pede " + c.Name("features", slug)
			}
		case "spell":
			slug := lastPart(p.Spell)
			if !slices.ContainsFunc(s.Spells, func(x SpellRef) bool { return x.Slug == slug }) {
				return "pede a magia " + c.Name("spells", slug)
			}
		}
	}
	return ""
}

func (c *Catalog) spellChoice(list []FeatureChoice, base FeatureChoice, cl ClassLevel, s Sheet) []FeatureChoice {
	for _, sc := range spellChoices[base.Slug] {
		ch := base
		ch.Key += sc.suffix
		ch.Type, ch.Choose, ch.counts, ch.granted = choiceSpell, sc.choose, sc.counts, !sc.book
		if sc.book {
			for _, x := range s.Spells {
				var d spellData
				if c.get("spells", x.Slug, &d) && d.Level >= sc.min && d.Level <= sc.max && hasRef(d.Classes, sc.class) {
					ch.Options = append(ch.Options, ChoiceOption{Kind: "spells", Slug: x.Slug, Name: d.Name})
				}
			}
			if sc.suffix != "" {
				ch.Name += fmt.Sprintf(" (%dº círculo)", sc.min)
			}
		} else {
			ch.Spells = &SpellFilter{Class: sc.class, Min: sc.min, Max: sc.max}
			if sc.max < 0 {
				ch.Spells.Max = c.maxSpellLevel(cl)
			}
		}
		list = append(list, ch)
	}
	return list
}

func (c *Catalog) maxSpellLevel(cl ClassLevel) int {
	var ld levelData
	c.get("levels", fmt.Sprintf("%s-%d", cl.Class, cl.Level), &ld)
	top := 0
	for n := 1; n <= 9; n++ {
		if ld.Spellcasting[fmt.Sprintf("spell_slots_level_%d", n)] > 0 {
			top = n
		}
	}
	return top
}

// abilityIncreases soma os aumentos escolhidos: os pontos do nível e os dos talentos.
func (c *Catalog) abilityIncreases(s Sheet, list []FeatureChoice) map[string]int {
	sum := map[string]int{}
	for _, ch := range list {
		if ch.Type == choiceIncrease {
			for i, p := range s.Choices.Features[ch.Key] {
				if i < ch.Choose && slices.ContainsFunc(ch.Options, func(o ChoiceOption) bool { return o.Slug == p }) {
					sum[p]++
				}
			}
		}
		if ch.Type != choiceAbility {
			continue
		}
		for i, p := range s.Choices.Features[ch.Key] {
			if i < ch.Choose && slices.Contains(AbilityOrder, p) {
				sum[p]++
			}
		}
		var fe featData
		if slug := pickedFeat(s.Choices.Features[ch.Key]); slug != "" && c.get("feats", slug, &fe) {
			for _, b := range fe.AbilityBonuses {
				sum[b.AbilityScore.Index] += b.Bonus
			}
		}
	}
	return sum
}

// finishChoices completa as opções que dependem da ficha, confere o que foi marcado e
// preenche Picked só com o que vale. skills = perícias com proficiência; langs = idiomas
// que já tem (nomes); profs = slugs de proficiência.
func (c *Catalog) finishChoices(s Sheet, list []FeatureChoice, skills, profs map[string]bool, langs []string, warn func(string, ...any)) []FeatureChoice {
	taken := map[string]bool{} // "tipo/nome" já escolhido em outro recurso
	for i := range list {
		ch := &list[i]
		ch.Picked = []PickedOption{}
		picks := s.Choices.Features[ch.Key]
		switch ch.Type {
		case choiceLanguage:
			for _, o := range c.allOf("languages") {
				if !slices.Contains(langs, o.Name) {
					ch.Options = append(ch.Options, ChoiceOption{Slug: o.Slug, Name: o.Name})
				}
			}
		case choiceExpertise:
			ch.Options = slices.DeleteFunc(ch.Options, func(o ChoiceOption) bool {
				has := profs[o.Slug] || skills[strings.TrimPrefix(o.Slug, "skill-")]
				return !has && !slices.Contains(picks, o.Slug)
			})
			for j, o := range ch.Options {
				if !profs[o.Slug] && !skills[strings.TrimPrefix(o.Slug, "skill-")] {
					ch.Options[j].Blocked = "sem proficiência"
				}
			}
		case choiceSkill, choiceProf:
			for j, o := range ch.Options {
				if profs[o.Slug] || skills[strings.TrimPrefix(o.Slug, "skill-")] {
					ch.Options[j].Blocked = "já tem"
				}
			}
		}
		if ch.Options == nil {
			ch.Options = []ChoiceOption{}
		}
		key := func(name string) string { return ch.Type + "/" + name }
		if ch.Type != choiceAbility && ch.Type != choiceIncrease {
			for j, o := range ch.Options {
				if o.Blocked == "" && taken[key(o.Name)] {
					ch.Options[j].Blocked = "já escolhida"
				}
			}
		}
		feat := false
		for _, p := range picks {
			if len(ch.Picked) >= ch.Choose || feat {
				warn("%s: escolhas a mais (a regra permite %d)", ch.Name, ch.Choose)
				break
			}
			o, why := c.resolvePick(*ch, p)
			if why == "" && ch.Type != choiceAbility && slices.ContainsFunc(ch.Picked, func(x PickedOption) bool { return x.Slug == p }) {
				why = "repetida"
			}
			if why != "" {
				warn("%s: %s — %s", ch.Name, o.Name, why)
				continue
			}
			feat = ch.Type == choiceAbility && strings.HasPrefix(p, FeatPrefix)
			ch.Picked = append(ch.Picked, o)
		}
		for _, o := range ch.Picked {
			taken[key(o.Name)] = true
			switch ch.Type {
			case choiceLanguage:
				langs = append(langs, o.Name)
			case choiceSkill: // a especialização de um nível seguinte já enxerga
				skills[strings.TrimPrefix(o.Slug, "skill-")] = true
			}
		}
		ch.Done = feat || len(ch.Picked) >= ch.Choose
	}
	return list
}

// resolvePick acha a opção marcada; why != "" diz por que ela não vale.
func (c *Catalog) resolvePick(ch FeatureChoice, p string) (o PickedOption, why string) {
	if feat, ok := strings.CutPrefix(p, FeatPrefix); ok && ch.Type == choiceAbility {
		o = PickedOption{"feats", feat, c.Name("feats", feat)}
		var d struct{}
		if len(ch.Picked) > 0 {
			return o, "o talento ocupa o aumento inteiro"
		}
		if !c.get("feats", feat, &d) {
			return o, "talento não encontrado no compêndio"
		}
		return o, ""
	}
	if f := ch.Spells; f != nil {
		var d spellData
		o = PickedOption{"spells", p, c.Name("spells", p)}
		switch {
		case !c.get("spells", p, &d):
			return o, "magia não encontrada no compêndio"
		case d.Level < f.Min || d.Level > f.Max:
			return o, "círculo fora do permitido"
		case f.Class != "" && !hasRef(d.Classes, f.Class):
			return o, "fora da lista da classe"
		}
		return o, ""
	}
	for _, x := range ch.Options {
		if x.Slug == p {
			return PickedOption{x.Kind, x.Slug, x.Name}, x.Blocked
		}
	}
	return PickedOption{Slug: p, Name: p}, "não é uma opção"
}
