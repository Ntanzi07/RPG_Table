// Package rules é o motor de regras de D&D 5e (2014).
//
// Ideia central (ADR 0013): a ficha guarda só ESCOLHAS (raça, classe, nível,
// atributos base, itens). Tudo que é derivado — modificadores, CA, PV, ataques,
// espaços de magia — é calculado aqui, A PARTIR DOS DADOS do compêndio.
// Nada de `if classe == "guerreiro"`: se a mesa cadastrar uma classe nova
// com a mesma estrutura, o motor já sabe calculá-la.
package rules

import (
	"encoding/json"
	"log"
	"strings"
	"sync"
)

// Kinds que o motor precisa ter em memória.
var Kinds = []string{
	"races", "subraces", "backgrounds", "classes", "subclasses", "levels",
	"traits", "proficiencies", "skills", "equipment", "magic-items", "features",
	"equipment-categories", "languages", "spells", "feats",
}

// Catalog é um cache em memória do compêndio (só leitura na prática).
// Carregar ~1.500 entradas leva milissegundos e evita ir ao banco a cada cálculo.
//
// O catálogo base tem os pacotes; cada campanha tem uma camada (Layer) por cima, com o
// conteúdo da mesa dela (ADR 0040).
type Catalog struct {
	base    *Catalog // nil no próprio catálogo base
	mu      sync.RWMutex
	layers  map[string]*Catalog
	entries map[string]json.RawMessage // "kind/slug" -> JSON
	skills  []string                   // ordem estável das perícias
}

func NewCatalog() *Catalog { return &Catalog{entries: map[string]json.RawMessage{}} }

// Layer devolve a camada de uma campanha: o que estiver nela vale no lugar do que está no
// catálogo base, só para essa campanha. Nasce vazia na primeira vez.
func (c *Catalog) Layer(campaign string) *Catalog {
	c.mu.Lock()
	defer c.mu.Unlock()
	l, ok := c.layers[campaign]
	if !ok {
		if c.layers == nil {
			c.layers = map[string]*Catalog{}
		}
		l = NewCatalog()
		l.base = c
		c.layers[campaign] = l
	}
	return l
}

// Put adiciona/substitui uma entrada (a última vence).
func (c *Catalog) Put(kind, slug string, data json.RawMessage) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, exists := c.entries[kind+"/"+slug]; !exists && kind == "skills" {
		c.skills = append(c.skills, slug)
	}
	c.entries[kind+"/"+slug] = data
}

// Delete remove uma entrada. Numa camada, a versão do catálogo base volta a valer.
func (c *Catalog) Delete(kind, slug string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.entries, kind+"/"+slug)
}

// Has diz se o motor usa este tipo (só esses ficam no cache).
func Has(kind string) bool {
	for _, k := range Kinds {
		if k == kind {
			return true
		}
	}
	return false
}

func (c *Catalog) Len() int {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return len(c.entries)
}

// raw procura na camada e depois no catálogo base.
func (c *Catalog) raw(key string) (json.RawMessage, bool) {
	c.mu.RLock()
	raw, ok := c.entries[key]
	c.mu.RUnlock()
	if !ok && c.base != nil {
		return c.base.raw(key)
	}
	return raw, ok
}

// slugs lista as entradas de um tipo, da camada e do catálogo base.
func (c *Catalog) slugs(kind string) map[string]bool {
	out := map[string]bool{}
	if c.base != nil {
		out = c.base.slugs(kind)
	}
	c.mu.RLock()
	defer c.mu.RUnlock()
	for k := range c.entries {
		if slug, ok := strings.CutPrefix(k, kind+"/"); ok {
			out[slug] = true
		}
	}
	return out
}

// get decodifica a entrada em v. Devolve false se não existir.
// Erro de decodificação é BUG (struct não bate com os dados): vai para o log
// em vez de se passar por "não encontrado" — foi assim que um traço sumiu calado.
func (c *Catalog) get(kind, slug string, v any) bool {
	if slug == "" {
		return false
	}
	raw, ok := c.raw(kind + "/" + slug)
	if !ok {
		return false
	}
	if err := json.Unmarshal(raw, v); err != nil {
		log.Printf("rules: %s/%s não bate com o formato esperado: %v", kind, slug, err)
		return false
	}
	return true
}

// Name devolve o nome de exibição de uma entrada (ou o próprio slug).
func (c *Catalog) Name(kind, slug string) string {
	var v struct {
		Name string `json:"name"`
	}
	if c.get(kind, slug, &v) && v.Name != "" {
		return v.Name
	}
	return slug
}

// skillSlugs: perícia não é conteúdo da mesa, então vem sempre do catálogo base.
func (c *Catalog) skillSlugs() []string {
	if c.base != nil {
		return c.base.skillSlugs()
	}
	c.mu.RLock()
	defer c.mu.RUnlock()
	return append([]string(nil), c.skills...)
}

// ---------- formatos dos dados (só os campos que o motor usa) ----------

type ref struct {
	Index string `json:"index"`
	Name  string `json:"name"`
}

type abilityBonus struct {
	AbilityScore ref `json:"ability_score"`
	Bonus        int `json:"bonus"`
}

type choice struct {
	Desc   string `json:"desc"`
	Choose int    `json:"choose"`
	Type   string `json:"type"`
	From   struct {
		OptionSetType string `json:"option_set_type"` // "options_array" | "resource_list" (= todos)
		Options       []struct {
			Item   ref     `json:"item"`
			Choice *choice `json:"choice"` // escolha aninhada (ex.: monge: ferramenta OU instrumento)
		} `json:"options"`
	} `json:"from"`
}

// flatten devolve todas as opções, abrindo escolhas aninhadas.
func (ch choice) flatten() []ref {
	out := []ref{}
	for _, o := range ch.From.Options {
		if o.Choice != nil {
			out = append(out, o.Choice.flatten()...)
		} else if o.Item.Index != "" {
			out = append(out, o.Item)
		}
	}
	return out
}

type raceData struct {
	Name                string         `json:"name"`
	Speed               int            `json:"speed"`
	AbilityBonuses      []abilityBonus `json:"ability_bonuses"`
	AbilityBonusOptions *struct {
		Choose int `json:"choose"`
		From   struct {
			Options []abilityBonus `json:"options"`
		} `json:"from"`
	} `json:"ability_bonus_options"`
	LanguageOptions *choice `json:"language_options"`
	Traits          []ref   `json:"traits"`
	RacialTraits    []ref   `json:"racial_traits"` // sub-raças usam este nome
	Languages       []ref   `json:"languages"`
	Race            *ref    `json:"race"` // sub-raça aponta para a raça
}

type traitData struct {
	Name          string `json:"name"`
	Proficiencies []ref  `json:"proficiencies"`
	// Atenção: nos TRAÇOS isto é um objeto; nas CLASSES é uma lista.
	// Com o tipo errado o Unmarshal falhava e o traço inteiro sumia.
	ProficiencyChoice *choice `json:"proficiency_choices"`
}

type backgroundData struct {
	Name                  string   `json:"name"`
	StartingProficiencies []ref    `json:"starting_proficiencies"`
	ProficiencyChoices    []choice `json:"proficiency_choices"` // ferramenta/instrumento/jogo à escolha (Common Pack)
	LanguageOptions       *choice  `json:"language_options"`
	Feature               *struct {
		Name string `json:"name"`
		Desc any    `json:"desc"`
	} `json:"feature"` // o recurso do antecedente (Shelter of the Faithful…)
	StartingEquipment       []equipCount  `json:"starting_equipment"`
	StartingEquipmentOption []equipChoice `json:"starting_equipment_options"`
	StartingGold            *struct {
		Quantity int    `json:"quantity"`
		Unit     string `json:"unit"`
	} `json:"starting_gold"`
}

// ---------- equipamento inicial (formato do 5e-database) ----------

type equipCount struct {
	Equipment ref `json:"equipment"`
	Quantity  int `json:"quantity"`
}

// equipChoice: "escolha N de ..." — a lista pode ser explícita (options_array)
// ou "qualquer item de uma categoria" (equipment_category).
type equipChoice struct {
	Desc   string `json:"desc"`
	Choose int    `json:"choose"`
	From   struct {
		OptionSetType     string        `json:"option_set_type"`
		Options           []equipOption `json:"options"`
		EquipmentCategory *ref          `json:"equipment_category"`
	} `json:"from"`
}

// equipOption é um dos três formatos: counted_reference (item fixo),
// multiple (vários itens juntos) ou choice (uma sub-escolha).
type equipOption struct {
	OptionType string        `json:"option_type"`
	Count      int           `json:"count"`
	Of         *ref          `json:"of"`
	Items      []equipOption `json:"items"`
	Choice     *equipChoice  `json:"choice"`
}

type classData struct {
	Name                    string        `json:"name"`
	StartingEquipment       []equipCount  `json:"starting_equipment"`
	StartingEquipmentOption []equipChoice `json:"starting_equipment_options"`
	HitDie                  int           `json:"hit_die"`
	Proficiencies           []ref         `json:"proficiencies"`
	ProficiencyChoice       []choice      `json:"proficiency_choices"`
	SavingThrows            []ref         `json:"saving_throws"`
	Spellcasting            *struct {
		Level   int `json:"level"`
		Ability ref `json:"spellcasting_ability"`
	} `json:"spellcasting"`
}

type levelData struct {
	Level        int            `json:"level"`
	Features     []ref          `json:"features"`
	Spellcasting map[string]int `json:"spellcasting"`
}

type proficiencyData struct {
	Name      string `json:"name"`
	Type      string `json:"type"`
	Reference ref    `json:"reference"`
}

type skillData struct {
	Name         string `json:"name"`
	AbilityScore ref    `json:"ability_score"`
}

type equipmentData struct {
	Name           string  `json:"name"`
	WeaponCategory string  `json:"weapon_category"`
	WeaponRange    string  `json:"weapon_range"`
	ArmorCategory  string  `json:"armor_category"`
	Weight         float64 `json:"weight"` // lb
	ArmorClass     *struct {
		Base     int  `json:"base"`
		DexBonus bool `json:"dex_bonus"`
		MaxBonus *int `json:"max_bonus"`
	} `json:"armor_class"`
	Damage          *damage `json:"damage"`
	TwoHandedDamage *damage `json:"two_handed_damage"`
	Properties      []ref   `json:"properties"`
	Range           *struct {
		Normal int `json:"normal"`
		Long   int `json:"long"`
	} `json:"range"`
}

type damage struct {
	Dice string `json:"damage_dice"`
	Type ref    `json:"damage_type"`
}
