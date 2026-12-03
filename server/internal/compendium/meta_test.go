package compendium

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestSpellEffects(t *testing.T) {
	cases := []struct {
		name string
		data string
		want []string
	}{
		{"fogo", `{"desc":["Each creature takes 8d6 fire damage on a failed save."]}`, []string{"fire"}},
		{"dois tipos, sem repetir", `{"desc":"2d6 cold damage and 2d6 fire damage. Then 1d6 cold damage."}`, []string{"cold", "fire"}},
		{"cura no texto", `{"desc":["A creature you touch regains a number of hit points equal to 1d8."]}`, []string{"healing"}},
		{"cura no campo", `{"desc":["Restore."],"heal_at_slot_level":{"1":"1d4"}}`, []string{"healing"}},
		{"no nível maior", `{"desc":["Bolt."],"higher_level":["The damage becomes lightning damage."]}`, []string{"lightning"}},
		{"nada", `{"desc":["You become invisible."]}`, []string{}},
		{"cura negada", `{"desc":["It takes 1d8 necrotic damage, and it can't regain hit points until your turn."]}`, []string{"necrotic"}},
	}
	for _, c := range cases {
		var d map[string]any
		if err := json.Unmarshal([]byte(c.data), &d); err != nil {
			t.Fatal(err)
		}
		if got := spellEffects(d); !slices.Equal(got, c.want) {
			t.Errorf("%s: %v, queria %v", c.name, got, c.want)
		}
	}
}

func TestEquipmentSub(t *testing.T) {
	cases := map[string]string{
		`{"weapon_category":"Martial","weapon_range":"Melee"}`:         "Martial Melee",
		`{"armor_category":"Light"}`:                                   "Light Armor",
		`{"armor_category":"Shield"}`:                                  "Shield",
		`{"gear_category":{"index":"ammunition","name":"Ammunition"}}`: "Ammunition",
		`{"tool_category":"Artisan's Tools"}`:                          "Artisan's Tools",
		`{"vehicle_category":"Waterborne Vehicles"}`:                   "Waterborne Vehicles",
		`{}`: "",
	}
	for in, want := range cases {
		var d map[string]any
		_ = json.Unmarshal([]byte(in), &d)
		if got := equipmentSub(d); got != want {
			t.Errorf("%s: %q, queria %q", in, got, want)
		}
	}
}

func TestMetaSubtypes(t *testing.T) {
	m := map[string]any{}
	_ = json.Unmarshal(extractMeta("monsters", []byte(`{"type":"humanoid","subtype":" Human ","size":"Medium"}`)), &m)
	if m["subtype"] != "human" {
		t.Errorf("subtipo do monstro: %v", m["subtype"])
	}
	_ = json.Unmarshal(extractMeta("magic-items", []byte(`{"equipment_category":{"name":"Wondrous Items"},"rarity":{"name":"Rare"}}`)), &m)
	if m["category"] != "Wondrous Item" {
		t.Errorf("categoria do item mágico: %v", m["category"])
	}
}
