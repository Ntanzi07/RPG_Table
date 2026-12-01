// open5e-convert: converte os dados do Open5e para o formato do SRD (5e-database),
// que é o que a API, o motor de regras e as telas entendem (ADR 0017).
//
// É um ETL OFFLINE: roda uma vez (ou quando quiser atualizar), e o resultado é
// commitado em internal/compendium/open5e/. A API só importa esses arquivos.
//
// Uso (dentro de server/):
//
//	git clone --depth 1 https://github.com/open5e/open5e-api.git /tmp/open5e
//	go run ./cmd/open5e-convert -src /tmp/open5e/data/v2 -out internal/compendium/open5e
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

// Livros incluídos: só os do sistema 5e-2014 que não duplicam o SRD.
// Fora: Level Up (a5e-*, outro sistema), 2024, Black Flag (outro sistema),
// Tome of Beasts original (a edição 2023 substitui), srd-2014 (já temos pelo 5e-database).
var books = []struct{ publisher, key string }{
	{"kobold-press", "tob-2023"}, {"kobold-press", "tob2"}, {"kobold-press", "tob3"},
	{"kobold-press", "ccdx"}, {"kobold-press", "deepm"}, {"kobold-press", "deepmx"},
	{"kobold-press", "kp"}, {"kobold-press", "wz"}, {"kobold-press", "vom"},
	{"somanyrobots", "spells-that-dont-suck"},
}

type fixture struct {
	PK     string         `json:"pk"`
	Fields map[string]any `json:"fields"`
}

type book struct {
	Key        string           `json:"key"`
	Name       string           `json:"name"`
	Publisher  string           `json:"publisher"`
	Authors    string           `json:"authors"`
	Year       string           `json:"year"`
	Licenses   []string         `json:"licenses"`
	Permalink  string           `json:"permalink"`
	Monsters   []map[string]any `json:"monsters"`
	Spells     []map[string]any `json:"spells"`
	MagicItems []map[string]any `json:"magic-items"`
}

func main() {
	src := flag.String("src", "", "pasta data/v2 do open5e-api")
	out := flag.String("out", "internal/compendium/open5e", "pasta de saída")
	flag.Parse()
	if *src == "" {
		log.Fatal("informe -src (pasta data/v2 do open5e-api)")
	}
	if err := os.MkdirAll(*out, 0o755); err != nil {
		log.Fatal(err)
	}

	var notice strings.Builder
	notice.WriteString("# Créditos — conteúdo do Open5e\n\nConvertido de https://github.com/open5e/open5e-api por cmd/open5e-convert.\n\n## Obras incluídas (OGL 1.0a, seção 15 / atribuição CC-BY)\n\n")
	usesOGL := false

	for _, b := range books {
		dir := filepath.Join(*src, b.publisher, b.key)
		doc := load(dir, "Document.json")[0].Fields
		pub := load(filepath.Join(*src, b.publisher), "Publisher.json")[0].Fields
		bk := book{
			Key: b.key, Name: str(doc["name"]), Publisher: str(pub["name"]), Authors: str(doc["author"]),
			Year: strings.SplitN(str(doc["publication_date"]), "-", 2)[0], Permalink: str(doc["permalink"]),
			Monsters: []map[string]any{}, Spells: []map[string]any{}, MagicItems: []map[string]any{},
		}
		for _, l := range doc["licenses"].([]any) {
			bk.Licenses = append(bk.Licenses, str(l))
			if l == "ogl-10a" {
				usesOGL = true
			}
		}
		bk.Monsters = convertMonsters(dir)
		for _, s := range load(dir, "Spell.json") {
			bk.Spells = append(bk.Spells, convertSpell(s))
		}
		for _, m := range load(dir, "MagicItem.json") {
			bk.MagicItems = append(bk.MagicItems, convertItem(m))
		}

		data, _ := json.MarshalIndent(bk, "", " ")
		if err := os.WriteFile(filepath.Join(*out, b.key+".json"), data, 0o644); err != nil {
			log.Fatal(err)
		}
		fmt.Printf("%-24s %4d monstros %4d magias %4d itens\n", b.key, len(bk.Monsters), len(bk.Spells), len(bk.MagicItems))
		fmt.Fprintf(&notice, "- **%s**. Copyright %s, %s; Authors: %s. Licença: %s. %s\n",
			bk.Name, bk.Year, bk.Publisher, bk.Authors, strings.Join(bk.Licenses, ", "), bk.Permalink)
	}

	notice.WriteString("\nConteúdo CC-BY 4.0: https://creativecommons.org/licenses/by/4.0/legalcode\n")
	if usesOGL {
		for _, l := range load(*src, "License.json") {
			if l.PK == "ogl-10a" {
				notice.WriteString("\n## Open Game License Version 1.0a\n\n" + str(l.Fields["desc"]) + "\n")
			}
		}
	}
	notice.WriteString(fmt.Sprintf("\n_Gerado em %s._\n", time.Now().Format("2006-01-02")))
	if err := os.WriteFile(filepath.Join(*out, "NOTICE.md"), []byte(notice.String()), 0o644); err != nil {
		log.Fatal(err)
	}
}

// ---------- monstros ----------

func convertMonsters(dir string) []map[string]any {
	// Ações e traços ficam em arquivos separados, ligados por "parent" (tabelas normalizadas).
	actions := map[string][]fixture{}
	for _, a := range load(dir, "CreatureAction.json") {
		p := str(a.Fields["parent"])
		actions[p] = append(actions[p], a)
	}
	traits := map[string][]fixture{}
	for _, t := range load(dir, "CreatureTrait.json") {
		p := str(t.Fields["parent"])
		traits[p] = append(traits[p], t)
	}

	out := []map[string]any{}
	for _, c := range load(dir, "Creature.json") {
		f := c.Fields
		m := map[string]any{
			"index": slug(c.PK), "name": f["name"], "size": title(str(f["size"])), "type": f["type"],
			"subtype": f["subcategory"], "alignment": f["alignment"],
			"armor_class": []map[string]any{{"type": orDefault(str(f["armor_detail"]), "natural"), "value": f["armor_class"]}},
			"hit_points":  f["hit_points"], "hit_dice": f["hit_dice"], "hit_points_roll": f["hit_dice"],
			"strength": f["ability_score_strength"], "dexterity": f["ability_score_dexterity"],
			"constitution": f["ability_score_constitution"], "intelligence": f["ability_score_intelligence"],
			"wisdom": f["ability_score_wisdom"], "charisma": f["ability_score_charisma"],
			"challenge_rating": num(f["challenge_rating"]), "xp": xpFor(f),
			"proficiency_bonus": f["proficiency_bonus"],
			"languages":         orDefault(str(f["languages_desc"]), joinAny(f["languages"])),
		}
		speed := map[string]string{}
		for _, k := range []string{"walk", "fly", "swim", "climb", "burrow"} {
			if v, ok := f[k].(float64); ok && v > 0 {
				speed[k] = fmt.Sprintf("%g ft.", v)
			}
		}
		m["speed"] = speed
		senses := map[string]any{}
		for _, k := range []string{"darkvision", "blindsight", "tremorsense", "truesight"} {
			if v, ok := f[k+"_range"].(float64); ok && v > 0 {
				senses[k] = fmt.Sprintf("%g ft.", v)
			}
		}
		senses["passive_perception"] = f["passive_perception"]
		m["senses"] = senses

		// salvaguardas e perícias viram "proficiencies", como no 5e-database
		profs := []map[string]any{}
		abbr := map[string]string{"strength": "STR", "dexterity": "DEX", "constitution": "CON", "intelligence": "INT", "wisdom": "WIS", "charisma": "CHA"}
		for _, ab := range []string{"strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"} {
			if v, ok := f["saving_throw_"+ab].(float64); ok {
				profs = append(profs, map[string]any{"value": v, "proficiency": map[string]string{
					"index": "saving-throw-" + strings.ToLower(abbr[ab])[:3], "name": "Saving Throw: " + abbr[ab]}})
			}
		}
		keys := sortedKeys(f)
		for _, k := range keys {
			if sk, ok := strings.CutPrefix(k, "skill_bonus_"); ok {
				if v, ok := f[k].(float64); ok {
					profs = append(profs, map[string]any{"value": v, "proficiency": map[string]string{
						"index": "skill-" + strings.ReplaceAll(sk, "_", "-"), "name": "Skill: " + title(strings.ReplaceAll(sk, "_", " "))}})
				}
			}
		}
		m["proficiencies"] = profs

		for _, k := range []string{"damage_vulnerabilities", "damage_resistances", "damage_immunities"} {
			if d := str(f[k+"_display"]); d != "" {
				m[k] = []string{d}
			} else {
				m[k] = []string{}
			}
		}
		ci := []map[string]string{}
		if list, ok := f["condition_immunities"].([]any); ok {
			for _, x := range list {
				ci = append(ci, map[string]string{"index": str(x), "name": title(str(x)), "url": "/api/2014/conditions/" + str(x)})
			}
		}
		m["condition_immunities"] = ci

		named := func(list []fixture) []map[string]any {
			sort.Slice(list, func(i, j int) bool {
				return num(list[i].Fields["order_in_statblock"]) < num(list[j].Fields["order_in_statblock"])
			})
			out := []map[string]any{}
			for _, x := range list {
				out = append(out, map[string]any{"name": x.Fields["name"], "desc": strings.TrimSpace(str(x.Fields["desc"]))})
			}
			return out
		}
		byType := map[string][]fixture{}
		for _, a := range actions[c.PK] {
			t := str(a.Fields["action_type"])
			byType[t] = append(byType[t], a)
		}
		m["special_abilities"] = named(traits[c.PK])
		m["actions"] = named(byType["ACTION"])
		m["bonus_actions"] = named(byType["BONUS_ACTION"])
		m["reactions"] = named(byType["REACTION"])
		m["legendary_actions"] = named(byType["LEGENDARY_ACTION"])
		out = append(out, m)
	}
	return out
}

// XP pela tabela de ND do livro quando o Open5e não traz o número.
var xpByCR = map[float64]int{0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800,
	6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000,
	16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000,
	25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000}

func xpFor(f map[string]any) any {
	if v, ok := f["experience_points_integer"].(float64); ok && v > 0 {
		return v
	}
	return xpByCR[num(f["challenge_rating"])]
}

// ---------- magias ----------

var castingTimes = map[string]string{
	"action": "1 action", "bonus-action": "1 bonus action", "reaction": "1 reaction",
	"minute": "1 minute", "10-minutes": "10 minutes", "hour": "1 hour", "8-hours": "8 hours",
	"12-hours": "12 hours", "24-hours": "24 hours",
}

func convertSpell(s fixture) map[string]any {
	f := s.Fields
	comps := []string{}
	for k, c := range map[string]string{"verbal": "V", "somatic": "S", "material": "M"} {
		if f[k] == true {
			comps = append(comps, c)
		}
	}
	sort.Slice(comps, func(i, j int) bool { return strings.Index("VSM", comps[i]) < strings.Index("VSM", comps[j]) })
	ct := str(f["casting_time"])
	if v, ok := castingTimes[ct]; ok {
		ct = v
	}
	classes := []map[string]string{}
	if list, ok := f["classes"].([]any); ok {
		for _, c := range list {
			if cls, ok := strings.CutPrefix(str(c), "srd_"); ok { // só classes do SRD (as que existem aqui)
				classes = append(classes, map[string]string{"index": cls, "name": title(cls), "url": "/api/2014/classes/" + cls})
			}
		}
	}
	school := str(f["school"])
	return map[string]any{
		"index": slug(s.PK), "name": f["name"], "level": f["level"],
		"school":       map[string]string{"index": school, "name": title(school), "url": "/api/2014/magic-schools/" + school},
		"casting_time": ct, "range": str(f["range_text"]), "components": comps,
		"material": f["material_specified"], "duration": title(str(f["duration"])),
		"concentration": f["concentration"] == true, "ritual": f["ritual"] == true,
		"classes": classes, "desc": paragraphs(str(f["desc"])), "higher_level": paragraphs(str(f["higher_level"])),
	}
}

// ---------- itens mágicos ----------

func convertItem(m fixture) map[string]any {
	f := m.Fields
	cat := str(f["category"])
	d := map[string]any{
		"index": slug(m.PK), "name": f["name"],
		"rarity":             map[string]string{"name": title(str(f["rarity"]))},
		"equipment_category": map[string]string{"index": cat, "name": title(cat)},
		"desc":               paragraphs(str(f["desc"])),
	}
	if f["requires_attunement"] == true {
		d["requires_attunement"] = true
	}
	return d
}

// ---------- utilidades ----------

func load(dir, name string) []fixture {
	b, err := os.ReadFile(filepath.Join(dir, name))
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		log.Fatal(err)
	}
	var out []fixture
	if err := json.Unmarshal(b, &out); err != nil {
		log.Fatalf("%s/%s: %v", dir, name, err)
	}
	return out
}

func slug(pk string) string { return strings.ToLower(strings.Replace(pk, "_", "-", 1)) }

func str(v any) string {
	if v == nil {
		return ""
	}
	return fmt.Sprint(v)
}

func num(v any) float64 {
	var f float64
	fmt.Sscan(str(v), &f)
	return f
}

func title(s string) string {
	words := strings.Fields(strings.ReplaceAll(s, "-", " "))
	for i, w := range words {
		words[i] = strings.ToUpper(w[:1]) + w[1:]
	}
	return strings.Join(words, " ")
}

func orDefault(s, def string) string {
	if s == "" {
		return def
	}
	return s
}

func joinAny(v any) string {
	list, _ := v.([]any)
	parts := []string{}
	for _, x := range list {
		parts = append(parts, title(str(x)))
	}
	return strings.Join(parts, ", ")
}

var paraSplit = regexp.MustCompile(`\n\s*\n`)

func paragraphs(s string) []string {
	out := []string{}
	for _, p := range paraSplit.Split(strings.TrimSpace(s), -1) {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

func sortedKeys(m map[string]any) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}
