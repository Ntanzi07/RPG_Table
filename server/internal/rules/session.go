package rules

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
)

// Painel de sessão (D4c): o estado que muda durante o jogo — PV, testes contra
// a morte, condições, inspiração, recursos gastos — e as regras de dano, cura
// e descanso do Livro do Jogador (2014). Funções puras: o handler trava a
// ficha no banco, chama ApplySession e grava o resultado.

type DeathSaves struct {
	Successes int `json:"successes"`
	Failures  int `json:"failures"`
}

// Session: o que fica no JSONB characters.session. PV ficam fora (colunas próprias).
type Session struct {
	DeathSaves  DeathSaves     `json:"deathSaves"`
	Conditions  []string       `json:"conditions"`
	Exhaustion  int            `json:"exhaustion"` // 0–6
	Inspiration bool           `json:"inspiration"`
	SlotsUsed   map[string]int `json:"slotsUsed"` // círculo ("1") → espaços gastos
	HitDiceUsed int            `json:"hitDiceUsed"`
	// LevelUp: o mestre subiu o nível; a ficha do jogador avisa o que escolher até ele dar "entendi".
	LevelUp *LevelUpNote `json:"levelUp,omitempty"`
}

// SessionState junta PV (colunas) e Session (JSONB). HPCurrent nil = PV cheios.
type SessionState struct {
	HPCurrent *int `json:"hpCurrent"`
	HPTemp    int  `json:"hpTemp"`
	Session
}

// SessionOp: o PATCH. Cada campo é opcional; a tela manda um de cada vez.
// Ordem ao aplicar: descanso → dano → cura → valores diretos.
type SessionOp struct {
	Rest       string      `json:"rest,omitempty"` // "short" | "long"
	Damage     int         `json:"damage,omitempty"`
	Heal       int         `json:"heal,omitempty"`
	HPCurrent  *int        `json:"hpCurrent,omitempty"`
	HPTemp     *int        `json:"hpTemp,omitempty"`
	DeathSaves *DeathSaves `json:"deathSaves,omitempty"`
	Conditions []string    `json:"conditions,omitempty"`
	Exhaustion *int        `json:"exhaustion,omitempty"`
	// Gastar dados de vida (descanso curto): o jogador rola na mesa e manda a SOMA
	// dos dados; o servidor soma CON × quantidade e cura. Dados não rolam no app.
	SpendHitDice *HitDiceRoll   `json:"spendHitDice,omitempty"`
	Inspiration  *bool          `json:"inspiration,omitempty"`
	SlotsUsed    map[string]int `json:"slotsUsed,omitempty"`
	HitDiceUsed  *int           `json:"hitDiceUsed,omitempty"`
	LevelUpSeen  bool           `json:"levelUpSeen,omitempty"` // o jogador leu o aviso de nível novo
}

// Limits: o que a ficha calculada permite (do motor).
type Limits struct {
	HPMax     int
	Level     int
	Slots     map[int]int // círculo → espaços totais
	PactMagic bool        // bruxo: espaços voltam no descanso curto
	ConMod    int         // somado a cada dado de vida gasto
	HitDieMax int         // maior dado de vida (d12 = 12): valida a soma rolada
}

// HitDiceRoll: quantos dados de vida gastar e a soma que saiu nos dados físicos.
type HitDiceRoll struct {
	Count int `json:"count"`
	Roll  int `json:"roll"`
}

// Condições do SRD que a tela oferece. Exaustão tem nível próprio (Exhaustion).
var Conditions = []string{
	"blinded", "charmed", "deafened", "frightened", "grappled", "incapacitated", "invisible",
	"paralyzed", "petrified", "poisoned", "prone", "restrained", "stunned", "unconscious",
}

// SessionError: pedido inválido (vira 400 com a mensagem em português).
type SessionError struct{ Msg string }

func (e SessionError) Error() string { return e.Msg }

func bad(format string, a ...any) error { return SessionError{fmt.Sprintf(format, a...)} }

// LimitsFor tira os limites do que o motor calculou.
func LimitsFor(c Computed, classes []ClassLevel) Limits {
	l := Limits{HPMax: c.HPMax, Level: c.Level, Slots: map[int]int{}}
	for _, sc := range c.Spellcasting {
		for lvl, n := range sc.Slots {
			l.Slots[lvl] += n
		}
	}
	l.PactMagic = len(classes) == 1 && classes[0].Class == "warlock"
	l.ConMod = c.Abilities["con"].Mod
	for _, hd := range c.HitDice { // "3d10" → 10
		if _, d, ok := strings.Cut(hd, "d"); ok {
			if n, err := strconv.Atoi(d); err == nil && n > l.HitDieMax {
				l.HitDieMax = n
			}
		}
	}
	return l
}

// ApplySession aplica o pedido e devolve o estado novo (o de entrada não muda).
func ApplySession(st SessionState, op SessionOp, lim Limits) (SessionState, error) {
	out := st
	out.Conditions = slices.Clone(st.Conditions)
	out.SlotsUsed = map[string]int{}
	for k, v := range st.SlotsUsed {
		out.SlotsUsed[k] = v
	}
	hp := lim.HPMax
	if st.HPCurrent != nil {
		hp = *st.HPCurrent
	}

	switch op.Rest {
	case "":
	case "short":
		if lim.PactMagic { // Magia de Pacto: espaços voltam no descanso curto
			out.SlotsUsed = map[string]int{}
		}
	case "long":
		hp = lim.HPMax
		out.HPTemp = 0
		out.SlotsUsed = map[string]int{}
		out.DeathSaves = DeathSaves{}
		// recupera metade dos dados de vida (mínimo 1) e 1 nível de exaustão
		out.HitDiceUsed = max(0, out.HitDiceUsed-max(1, lim.Level/2))
		out.Exhaustion = max(0, out.Exhaustion-1)
	default:
		return st, bad("descanso desconhecido: %q", op.Rest)
	}

	if op.Damage < 0 || op.Heal < 0 {
		return st, bad("dano e cura são valores positivos")
	}
	if op.Damage > 0 {
		wasDown := hp == 0
		absorbed := min(out.HPTemp, op.Damage) // PV temporários absorvem primeiro
		out.HPTemp -= absorbed
		hp = max(0, hp-(op.Damage-absorbed))
		if wasDown && op.Damage > absorbed { // dano caído = 1 falha no teste contra a morte
			out.DeathSaves.Failures = min(3, out.DeathSaves.Failures+1)
		}
	}
	// Dados de vida: no descanso curto, cada dado gasto cura (rolagem + CON), mínimo 0.
	if h := op.SpendHitDice; h != nil && h.Count > 0 {
		available := lim.Level - out.HitDiceUsed
		if h.Count > available {
			return st, bad("só restam %d dados de vida (de %d)", available, lim.Level)
		}
		if h.Roll < h.Count || (lim.HitDieMax > 0 && h.Roll > h.Count*lim.HitDieMax) {
			return st, bad("com %d dado(s) de d%d, a soma vai de %d a %d", h.Count, lim.HitDieMax, h.Count, h.Count*lim.HitDieMax)
		}
		out.HitDiceUsed += h.Count
		op.Heal += max(0, h.Roll+lim.ConMod*h.Count)
	}
	if op.Heal > 0 {
		if hp == 0 { // voltou a ficar de pé: zera os testes contra a morte
			out.DeathSaves = DeathSaves{}
		}
		hp = min(lim.HPMax, hp+op.Heal)
	}

	if op.HPCurrent != nil {
		if *op.HPCurrent < 0 || *op.HPCurrent > lim.HPMax {
			return st, bad("PV atuais devem ficar entre 0 e %d", lim.HPMax)
		}
		hp = *op.HPCurrent
	}
	if op.HPTemp != nil {
		if *op.HPTemp < 0 || *op.HPTemp > 999 {
			return st, bad("PV temporários devem ficar entre 0 e 999")
		}
		out.HPTemp = *op.HPTemp
	}
	if d := op.DeathSaves; d != nil {
		if d.Successes < 0 || d.Successes > 3 || d.Failures < 0 || d.Failures > 3 {
			return st, bad("testes contra a morte vão de 0 a 3")
		}
		out.DeathSaves = *d
	}
	if op.Conditions != nil {
		seen := map[string]bool{}
		out.Conditions = []string{}
		for _, c := range op.Conditions {
			if !slices.Contains(Conditions, c) {
				return st, bad("condição desconhecida: %q", c)
			}
			if !seen[c] {
				seen[c] = true
				out.Conditions = append(out.Conditions, c)
			}
		}
	}
	if op.Exhaustion != nil {
		if *op.Exhaustion < 0 || *op.Exhaustion > 6 {
			return st, bad("exaustão vai de 0 a 6")
		}
		out.Exhaustion = *op.Exhaustion
	}
	if op.Inspiration != nil {
		out.Inspiration = *op.Inspiration
	}
	for k, used := range op.SlotsUsed {
		lvl, err := strconv.Atoi(k)
		if err != nil || used < 0 || used > lim.Slots[lvl] {
			return st, bad("espaços de %sº círculo: %d gastos de %d", k, used, lim.Slots[lvl])
		}
		if used == 0 {
			delete(out.SlotsUsed, k)
		} else {
			out.SlotsUsed[k] = used
		}
	}
	if op.HitDiceUsed != nil {
		if *op.HitDiceUsed < 0 || *op.HitDiceUsed > lim.Level {
			return st, bad("dados de vida gastos devem ficar entre 0 e %d", lim.Level)
		}
		out.HitDiceUsed = *op.HitDiceUsed
	}

	if op.LevelUpSeen {
		out.LevelUp = nil
	}

	// PV cheios voltam a ser "nil" (a ficha mostra o máximo, mesmo se ele mudar ao subir de nível).
	if hp >= lim.HPMax {
		out.HPCurrent = nil
	} else {
		out.HPCurrent = &hp
	}
	return out, nil
}

// AdjustHP: PV atuais depois de editar a ficha. Máximo maior soma o ganho (quem está
// caído continua em 0); máximo menor só corta o que passar.
func AdjustHP(current, before, after int) int {
	if current > 0 {
		current += max(0, after-before)
	}
	return min(current, after)
}
