package compendium

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
)

// Meta é o extractMeta exportado: o conteúdo da mesa usa o mesmo resumo para listas.
func Meta(kind string, raw json.RawMessage) json.RawMessage { return extractMeta(kind, raw) }

// extractMeta tira de cada tipo os poucos campos que aparecem nas LISTAS
// (ex.: nível e escola da magia). Assim a busca não precisa devolver o JSON
// inteiro de 300 monstros para montar uma tabela.
func extractMeta(kind string, raw json.RawMessage) json.RawMessage {
	var d map[string]any
	if err := json.Unmarshal(raw, &d); err != nil {
		return json.RawMessage(`{}`)
	}
	m := map[string]any{}
	switch kind {
	case "spells":
		m["level"] = d["level"]
		m["school"] = refName(d["school"])
		m["concentration"] = d["concentration"]
		m["ritual"] = d["ritual"]
		m["castingTime"] = d["casting_time"]
		m["classes"] = refNames(d["classes"])
		m["effects"] = spellEffects(d)
	case "monsters":
		m["cr"] = d["challenge_rating"]
		m["type"] = d["type"]
		m["size"] = d["size"]
		m["xp"] = d["xp"]
		if st, ok := d["subtype"].(string); ok && strings.TrimSpace(st) != "" {
			m["subtype"] = strings.ToLower(strings.TrimSpace(st))
		}
	case "equipment":
		m["category"] = refName(d["equipment_category"])
		if sub := equipmentSub(d); sub != "" {
			m["sub"] = sub
		}
		m["weight"] = d["weight"]
		if c, ok := d["cost"].(map[string]any); ok {
			m["cost"] = fmt.Sprintf("%v %v", c["quantity"], c["unit"])
		}
	case "magic-items":
		m["rarity"] = refName(d["rarity"])
		cat := refName(d["equipment_category"])
		if cat == "Wondrous Items" { // o SRD usa os dois nomes; um só na barra do compêndio
			cat = "Wondrous Item"
		}
		m["category"] = cat
	case "backgrounds":
		// perícias do antecedente, para o cartão do criador ("Insight · Persuasion")
		skills := []any{}
		if list, ok := d["starting_proficiencies"].([]any); ok {
			for _, p := range list {
				if n, ok := refName(p).(string); ok && len(n) > 7 && n[:7] == "Skill: " {
					skills = append(skills, n[7:])
				}
			}
		}
		m["skills"] = skills
	case "classes":
		// O suficiente para o cartão de classe do criador (dado de vida, salvaguardas,
		// armaduras, conjuração) sem buscar a entrada inteira de cada classe.
		m["hitDie"] = d["hit_die"]
		m["saves"] = refNames(d["saving_throws"])
		m["armor"] = armorProfs(d["proficiencies"])
		if sc, ok := d["spellcasting"].(map[string]any); ok {
			m["spellcasting"] = refName(sc["spellcasting_ability"])
		}
	case "races":
		m["speed"] = d["speed"]
		m["size"] = d["size"]
	case "subraces":
		m["race"] = refName(d["race"])
		m["raceSlug"] = refIndex(d["race"])
	case "subclasses", "levels":
		m["class"] = refName(d["class"])
		m["classSlug"] = refIndex(d["class"])
		if kind == "levels" {
			m["level"] = d["level"]
		}
	case "features":
		m["class"] = refName(d["class"])
		m["level"] = d["level"]
		if sc := refName(d["subclass"]); sc != nil {
			m["subclass"] = sc
		}
	}
	b, _ := json.Marshal(m)
	return b
}

// As referências nos dados têm o formato {"index","name","url"}
// (ou só {"name"}, como em rarity). Devolve o name, ou nil.
func refName(v any) any {
	if r, ok := v.(map[string]any); ok {
		return r["name"]
	}
	return nil
}

func refIndex(v any) any {
	if r, ok := v.(map[string]any); ok {
		return r["index"]
	}
	return nil
}

func refNames(v any) []any {
	list, _ := v.([]any)
	out := []any{}
	for _, x := range list {
		if n := refName(x); n != nil {
			out = append(out, n)
		}
	}
	return out
}

// armorProfs: das proficiências da classe, só as de armadura/escudo, em forma curta
// ("light", "medium", "heavy", "shields"; "all-armor" vira as três).
func armorProfs(v any) []string {
	out := []string{}
	list, _ := v.([]any)
	for _, it := range list {
		r, _ := it.(map[string]any)
		switch r["index"] {
		case "all-armor":
			out = append(out, "light", "medium", "heavy")
		case "light-armor":
			out = append(out, "light")
		case "medium-armor":
			out = append(out, "medium")
		case "heavy-armor":
			out = append(out, "heavy")
		case "shields":
			out = append(out, "shields")
		}
	}
	return out
}

// ── Subtipos do compêndio (ADR 0032) ──

// Tipos de dano do livro, como aparecem no texto ("fire damage").
var damageRe = regexp.MustCompile(`(?i)\b(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder) damage\b`)

// Cura: "regains 2d8 hit points", "regain hit points equal to…", "regains a number of hit points".
// O que vem logo antes (negRe) descarta "can't regain hit points" (Chill Touch é dano, não cura).
var (
	healRe = regexp.MustCompile(`(?i)\bregains?\b[^.]{0,60}\bhit points\b`)
	negRe  = regexp.MustCompile(`(?i)\b(can't|cannot|can not|doesn't|don't|no longer|unable to)\s+$`)
)

// heals: alguma menção a recuperar PV que não seja negada logo antes.
func heals(text string) bool {
	for _, loc := range healRe.FindAllStringIndex(text, -1) {
		if !negRe.MatchString(text[max(0, loc[0]-20):loc[0]]) {
			return true
		}
	}
	return false
}

// spellEffects: o que a magia FAZ, tirado do texto (os dados não trazem): tipos de dano e "healing".
// É aproximado — uma magia que só cita "fire damage" de passagem entra em fogo. Sem nada: lista vazia.
func spellEffects(d map[string]any) []string {
	text := textOf(d["desc"]) + " " + textOf(d["higher_level"])
	seen := map[string]bool{}
	out := []string{}
	for _, m := range damageRe.FindAllStringSubmatch(text, -1) {
		t := strings.ToLower(m[1])
		if !seen[t] {
			seen[t] = true
			out = append(out, t)
		}
	}
	if _, ok := d["heal_at_slot_level"]; ok || heals(text) {
		out = append(out, "healing")
	}
	return out
}

// textOf junta desc em string ou lista de strings.
func textOf(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case []any:
		parts := make([]string, 0, len(x))
		for _, p := range x {
			if s, ok := p.(string); ok {
				parts = append(parts, s)
			}
		}
		return strings.Join(parts, " ")
	}
	return ""
}

// equipmentSub: a subcategoria do equipamento ("Martial Melee", "Light Armor", "Standard Gear"…).
// Em inglês, como o resto do meta; a tela traduz.
func equipmentSub(d map[string]any) string {
	str := func(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }
	if wc := str(d["weapon_category"]); wc != "" {
		return strings.TrimSpace(wc + " " + str(d["weapon_range"]))
	}
	if ac := str(d["armor_category"]); ac != "" {
		if ac == "Shield" {
			return "Shield"
		}
		return ac + " Armor"
	}
	if g, ok := refName(d["gear_category"]).(string); ok && g != "" {
		return g
	}
	if t := str(d["tool_category"]); t != "" {
		return t
	}
	return str(d["vehicle_category"])
}
