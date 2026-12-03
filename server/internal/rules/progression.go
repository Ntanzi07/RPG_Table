package rules

import (
	"encoding/json"
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// Progressão da classe (tabela "nível 1–20" do livro): o que a classe — e a
// subclasse, se escolhida — ganha em cada nível. O criador guiado mostra isso
// no passo Classe; depois serve também para a tela de subir de nível.
//
// Fontes: no SRD os recursos ficam em "levels" (fighter-3, champion-3); nas
// subclasses da mesa/pacotes (Nysara) ficam dentro da própria subclasse,
// com a descrição junto.

type Progression struct {
	Class         string             `json:"class"`
	Name          string             `json:"name"`
	SubclassLevel int                `json:"subclassLevel"` // nível em que a classe escolhe a subclasse
	Subclass      string             `json:"subclass,omitempty"`
	SubclassName  string             `json:"subclassName,omitempty"`
	Columns       []ProgressionCol   `json:"columns"` // colunas extras (fúria, ataque furtivo, espaços de magia…)
	Levels        []ProgressionLevel `json:"levels"`
}

type ProgressionCol struct {
	Key   string `json:"key"`
	Label string `json:"label"`
}

type ProgressionLevel struct {
	Level     int               `json:"level"`
	ProfBonus int               `json:"profBonus"`
	Features  []ProgFeature     `json:"features"`
	Values    map[string]string `json:"values"`
}

type ProgFeature struct {
	Kind     string `json:"kind"` // onde ler a descrição no compêndio ("features"); vazio se Desc vem junto
	Slug     string `json:"slug,omitempty"`
	Name     string `json:"name"`
	Desc     string `json:"desc,omitempty"`
	Subclass bool   `json:"subclass,omitempty"` // recurso da subclasse (não da classe base)
}

// Nível em que cada classe escolhe a subclasse (Livro do Jogador 2014).
// As demais (e classes criadas pela mesa) escolhem no 3º.
var subclassLevels = map[string]int{"cleric": 1, "sorcerer": 1, "warlock": 1, "druid": 2, "wizard": 2}

// SubclassLevel: em que nível a classe escolhe a subclasse.
func SubclassLevel(class string) int {
	if l, ok := subclassLevels[class]; ok {
		return l
	}
	return 3
}

// Rótulos das colunas conhecidas, na ordem em que aparecem na tabela.
// Chave desconhecida (classe da mesa) entra no fim, com o nome cru.
var progressionCols = []ProgressionCol{
	{"rage_count", "Fúrias"},
	{"rage_damage_bonus", "Dano da fúria"},
	{"brutal_critical_dice", "Crítico brutal [dados]"},
	{"bardic_inspiration_die", "Inspiração [d]"},
	{"song_of_rest_die", "Canção de descanso [d]"},
	{"channel_divinity_charges", "Canalizar divindade"},
	{"destroy_undead_cr", "Destruir mortos-vivos [ND]"},
	{"wild_shape_max_cr", "Forma selvagem [ND]"},
	{"action_surges", "Surto de ação"},
	{"indomitable_uses", "Indomável"},
	{"extra_attacks", "Ataques extras"},
	{"martial_arts", "Artes marciais"},
	{"ki_points", "Ki"},
	{"unarmored_movement", "Desloc. sem armadura [ft]"},
	{"aura_range", "Aura [ft]"},
	{"favored_enemies", "Inimigos favoritos"},
	{"favored_terrain", "Terrenos favoritos"},
	{"sneak_attack", "Ataque furtivo"},
	{"sorcery_points", "Pontos de feitiçaria"},
	{"metamagic_known", "Metamagias"},
	{"invocations_known", "Invocações"},
	{"arcane_recovery_levels", "Recuperação arcana"},
	{"cantrips_known", "Truques"},
	{"spells_known", "Magias conhecidas"},
	{"spell_slots_level_1", "1º"}, {"spell_slots_level_2", "2º"}, {"spell_slots_level_3", "3º"},
	{"spell_slots_level_4", "4º"}, {"spell_slots_level_5", "5º"}, {"spell_slots_level_6", "6º"},
	{"spell_slots_level_7", "7º"}, {"spell_slots_level_8", "8º"}, {"spell_slots_level_9", "9º"},
}

// Colunas que só fariam barulho na tabela (detalhes que o texto do recurso já explica).
var progressionSkip = map[string]bool{
	"wild_shape_swim": true, "wild_shape_fly": true, "creating_spell_slots": true,
	"magical_secrets_max_5": true, "magical_secrets_max_7": true, "magical_secrets_max_9": true,
	"mystic_arcanum_level_6": true, "mystic_arcanum_level_7": true, "mystic_arcanum_level_8": true,
	"mystic_arcanum_level_9": true, "spell_slots_level": true, "spell_slot_level": true,
}

type progressionLevelData struct {
	Level         int                        `json:"level"`
	ProfBonus     int                        `json:"prof_bonus"`
	Features      []ref                      `json:"features"`
	ClassSpecific map[string]json.RawMessage `json:"class_specific"`
	Spellcasting  map[string]json.RawMessage `json:"spellcasting"`
}

// Progression monta a tabela 1–20. ok=false se a classe não existe.
func (c *Catalog) Progression(class, subclass string) (Progression, bool) {
	var cd classData
	if !c.get("classes", class, &cd) {
		return Progression{}, false
	}
	p := Progression{Class: class, Name: cd.Name, SubclassLevel: SubclassLevel(class), Columns: []ProgressionCol{}}

	// Subclasse: no SRD os recursos estão em "levels"; na mesa/pacotes, dentro dela.
	var sc struct {
		Name     string `json:"name"`
		Class    ref    `json:"class"`
		Features []struct {
			Level int    `json:"level"`
			Name  string `json:"name"`
			Desc  any    `json:"desc"`
		} `json:"features"`
	}
	hasSub := subclass != "" && c.get("subclasses", subclass, &sc) && sc.Class.Index == class
	if hasSub {
		p.Subclass, p.SubclassName = subclass, sc.Name
	}

	used := map[string]bool{} // colunas com algum valor diferente de zero
	for l := 1; l <= 20; l++ {
		lv := ProgressionLevel{Level: l, ProfBonus: ProficiencyBonus(l), Features: []ProgFeature{}, Values: map[string]string{}}
		var ld progressionLevelData
		if c.get("levels", fmt.Sprintf("%s-%d", class, l), &ld) {
			if ld.ProfBonus > 0 {
				lv.ProfBonus = ld.ProfBonus
			}
			for _, f := range ld.Features {
				lv.Features = append(lv.Features, ProgFeature{Kind: "features", Slug: f.Index, Name: f.Name})
			}
			for _, m := range []map[string]json.RawMessage{ld.ClassSpecific, ld.Spellcasting} {
				for k, raw := range m {
					if progressionSkip[k] {
						continue
					}
					if v := progressionValue(raw); v != "" {
						lv.Values[k] = v
						used[k] = true
					}
				}
			}
		}
		if hasSub {
			var sld progressionLevelData
			if c.get("levels", fmt.Sprintf("%s-%d", subclass, l), &sld) {
				for _, f := range sld.Features {
					lv.Features = append(lv.Features, ProgFeature{Kind: "features", Slug: f.Index, Name: f.Name, Subclass: true})
				}
			}
			for _, f := range sc.Features {
				if f.Level == l {
					lv.Features = append(lv.Features, ProgFeature{Name: f.Name, Desc: descText(f.Desc), Subclass: true})
				}
			}
		}
		p.Levels = append(p.Levels, lv)
	}

	// Colunas: as conhecidas na ordem do livro, depois as desconhecidas em ordem alfabética.
	known := map[string]bool{}
	for _, col := range progressionCols {
		known[col.Key] = true
		if used[col.Key] {
			p.Columns = append(p.Columns, col)
		}
	}
	var extra []string
	for k := range used {
		if !known[k] {
			extra = append(extra, k)
		}
	}
	sort.Strings(extra)
	for _, k := range extra {
		p.Columns = append(p.Columns, ProgressionCol{k, strings.ReplaceAll(k, "_", " ")})
	}
	return p, true
}

// progressionValue: número → "3"; dado {dice_count, dice_value} → "1d6"; zero/vazio/outros → "".
func progressionValue(raw json.RawMessage) string {
	var n float64
	if json.Unmarshal(raw, &n) == nil {
		if n == 0 {
			return ""
		}
		return strconv.FormatFloat(n, 'f', -1, 64)
	}
	var dice struct {
		Count int `json:"dice_count"`
		Value int `json:"dice_value"`
	}
	if json.Unmarshal(raw, &dice) == nil && dice.Count > 0 && dice.Value > 0 {
		return fmt.Sprintf("%dd%d", dice.Count, dice.Value)
	}
	return ""
}

// descText: "desc" pode ser string ou lista de parágrafos.
func descText(v any) string {
	switch d := v.(type) {
	case string:
		return d
	case []any:
		parts := make([]string, 0, len(d))
		for _, p := range d {
			if s, ok := p.(string); ok {
				parts = append(parts, s)
			}
		}
		return strings.Join(parts, "\n\n")
	}
	return ""
}
