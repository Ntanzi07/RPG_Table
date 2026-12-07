package rules

// Proficiências que a subclasse dá. Nos pacotes próprios (Nysara) elas vêm no campo
// "proficiencies" da entrada; o SRD só as descreve no texto do recurso ("Bonus
// Proficiency: you gain proficiency with heavy armor"), então ficam nesta tabela.
// São as únicas duas do SRD 5.1.
var srdSubclassGrants = map[string]struct {
	level  int      // a partir de que nível da classe
	profs  []string // proficiências fixas
	skills int      // perícias à escolha (qualquer uma)
}{
	"life": {level: 1, profs: []string{"heavy-armor"}},
	"lore": {level: 3, skills: 3},
}

// subclassGrants: proficiências fixas e quantas perícias à escolha a subclasse dá neste nível.
func (c *Catalog) subclassGrants(subclass string, level int) (profs []string, skills int) {
	if subclass == "" {
		return nil, 0
	}
	var sc struct {
		Proficiencies []ref `json:"proficiencies"`
	}
	c.get("subclasses", subclass, &sc)
	for _, p := range sc.Proficiencies {
		profs = append(profs, p.Index)
	}
	if g, ok := srdSubclassGrants[subclass]; ok && level >= g.level {
		profs = append(profs, g.profs...)
		skills = g.skills
	}
	return profs, skills
}
