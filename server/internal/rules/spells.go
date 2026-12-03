package rules

// Magias da ficha (D4d): quantas a classe permite e o que a ficha escolheu.
// Regras do Livro do Jogador 2014. Como o resto do motor, fora da regra
// vira AVISO (o mestre decide), nunca bloqueio.

// Como cada classe escolhe magias.
var spellModes = map[string]string{
	"bard": "known", "sorcerer": "known", "ranger": "known", "warlock": "known",
	"cleric": "prepared", "druid": "prepared", "paladin": "prepared",
	"wizard": "spellbook",
}

// SpellOut: uma magia da ficha já resolvida no compêndio (para a aba Magias).
type SpellOut struct {
	Slug          string `json:"slug"`
	Name          string `json:"name"`
	Level         int    `json:"level"`
	School        string `json:"school"`
	Prepared      bool   `json:"prepared"`
	Concentration bool   `json:"concentration"`
	Ritual        bool   `json:"ritual"`
	CastingTime   string `json:"castingTime"`
	Range         string `json:"range"`
	OffList       bool   `json:"offList,omitempty"` // fora da lista da classe (permitido, com aviso)
}

type spellData struct {
	Name          string `json:"name"`
	Level         int    `json:"level"`
	School        ref    `json:"school"`
	Classes       []ref  `json:"classes"`
	Concentration bool   `json:"concentration"`
	Ritual        bool   `json:"ritual"`
	CastingTime   string `json:"casting_time"`
	Range         string `json:"range"`
}

// spellLimits preenche modo e limites de uma classe conjuradora.
func spellLimits(sp *Spellcasting, class string, level, spellsKnown, abilityMod int) {
	sp.ClassSlug = class
	sp.Mode = spellModes[class]
	switch sp.Mode {
	case "known":
		sp.SpellsKnown = spellsKnown
	case "prepared":
		n := level
		if class == "paladin" {
			n = level / 2 // meio-conjurador: modificador + metade do nível
		}
		sp.PreparedMax = max(1, abilityMod+n)
	case "spellbook":
		sp.SpellsKnown = 6 + 2*(level-1) // 6 no 1º nível, +2 por nível de mago
		sp.PreparedMax = max(1, abilityMod+level)
	}
	if sp.MaxLevel == 0 && sp.Mode != "" { // ex.: paladino/patrulheiro no 1º nível
		sp.SpellsKnown, sp.PreparedMax = 0, 0
	}
}

// computeSpells resolve as magias da ficha e confere os limites.
func (c *Catalog) computeSpells(s Sheet, out *Computed, warn func(string, ...any)) {
	var sc *Spellcasting
	if len(out.Spellcasting) == 1 {
		sc = &out.Spellcasting[0]
	}
	if len(s.Spells) > 0 && len(out.Spellcasting) == 0 {
		warn("a ficha tem magias, mas a classe não conjura")
	}
	sub := map[string]bool{} // magias da subclasse: sempre preparadas e fora da conta
	for _, sp := range out.Spellcasting {
		for _, x := range sp.SubclassSpells {
			sub[x.Slug] = true
		}
	}

	cantrips, leveled, prepared := 0, 0, 0
	seen := map[string]bool{}
	for _, ref := range s.Spells {
		if seen[ref.Slug] {
			continue
		}
		seen[ref.Slug] = true
		var d spellData
		if !c.get("spells", ref.Slug, &d) {
			warn("magia %q não encontrada no compêndio", ref.Slug)
			continue
		}
		o := SpellOut{
			Slug: ref.Slug, Name: d.Name, Level: d.Level, School: d.School.Name, Prepared: ref.Prepared,
			Concentration: d.Concentration, Ritual: d.Ritual, CastingTime: d.CastingTime, Range: d.Range,
		}
		if sc != nil && !sub[ref.Slug] {
			o.OffList = !hasRef(d.Classes, sc.ClassSlug)
			if o.OffList {
				warn("%s não é da lista de magias de %s", d.Name, sc.Class)
			}
			if d.Level > sc.MaxLevel {
				warn("%s é de %dº círculo; no nível atual o máximo é %dº", d.Name, d.Level, sc.MaxLevel)
			}
		}
		if d.Level == 0 {
			o.Prepared = true // truque está sempre disponível
			cantrips++
		} else if !sub[ref.Slug] {
			leveled++
			if ref.Prepared {
				prepared++
			}
		}
		out.Spells = append(out.Spells, o)
	}
	if sc == nil {
		return
	}
	if cantrips > sc.CantripsKnown {
		warn("%d truques escolhidos; %s conhece %d", cantrips, sc.Class, sc.CantripsKnown)
	}
	switch sc.Mode {
	case "known":
		if leveled > sc.SpellsKnown {
			warn("%d magias conhecidas; a regra permite %d", leveled, sc.SpellsKnown)
		}
	case "prepared":
		if prepared > sc.PreparedMax {
			warn("%d magias preparadas; a regra permite %d", prepared, sc.PreparedMax)
		}
	case "spellbook":
		if leveled > sc.SpellsKnown {
			warn("%d magias no grimório; no nível atual seriam %d (o mestre pode liberar as copiadas de pergaminhos)", leveled, sc.SpellsKnown)
		}
		if prepared > sc.PreparedMax {
			warn("%d magias preparadas; a regra permite %d", prepared, sc.PreparedMax)
		}
	}
}

func hasRef(list []ref, index string) bool {
	for _, r := range list {
		if r.Index == index {
			return true
		}
	}
	return false
}
