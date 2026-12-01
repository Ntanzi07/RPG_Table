package compendium

import (
	"encoding/json"
	"fmt"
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
	case "monsters":
		m["cr"] = d["challenge_rating"]
		m["type"] = d["type"]
		m["size"] = d["size"]
		m["xp"] = d["xp"]
	case "equipment":
		m["category"] = refName(d["equipment_category"])
		m["weight"] = d["weight"]
		if c, ok := d["cost"].(map[string]any); ok {
			m["cost"] = fmt.Sprintf("%v %v", c["quantity"], c["unit"])
		}
	case "magic-items":
		m["rarity"] = refName(d["rarity"])
		m["category"] = refName(d["equipment_category"])
	case "classes":
		m["hitDie"] = d["hit_die"]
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
