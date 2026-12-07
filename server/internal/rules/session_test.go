package rules

import "testing"

func intp(n int) *int { return &n }

var lim = Limits{HPMax: 30, Level: 4, Slots: map[int]int{1: 4, 2: 3}}

func hpOf(s SessionState) int {
	if s.HPCurrent == nil {
		return lim.HPMax
	}
	return *s.HPCurrent
}

func TestDamageTempFirstAndFloor(t *testing.T) {
	st := SessionState{HPTemp: 5}
	st, err := ApplySession(st, SessionOp{Damage: 8}, lim)
	if err != nil || st.HPTemp != 0 || hpOf(st) != 27 {
		t.Fatalf("temp absorve primeiro: temp=%d pv=%d err=%v", st.HPTemp, hpOf(st), err)
	}
	st, _ = ApplySession(st, SessionOp{Damage: 100}, lim)
	if hpOf(st) != 0 || st.DeathSaves.Failures != 0 {
		t.Fatalf("cair a 0 não é falha: pv=%d falhas=%d", hpOf(st), st.DeathSaves.Failures)
	}
	st, _ = ApplySession(st, SessionOp{Damage: 3}, lim)
	if st.DeathSaves.Failures != 1 {
		t.Fatalf("dano caído = 1 falha, veio %d", st.DeathSaves.Failures)
	}
}

func TestHealResetsDeathSavesAndCaps(t *testing.T) {
	st := SessionState{HPCurrent: intp(0), Session: Session{DeathSaves: DeathSaves{Successes: 2, Failures: 1}}}
	st, _ = ApplySession(st, SessionOp{Heal: 50}, lim)
	if st.HPCurrent != nil || st.DeathSaves != (DeathSaves{}) {
		t.Fatalf("cura acima do máximo volta a 'cheio' e zera os testes: %+v", st)
	}
}

func TestLongRest(t *testing.T) {
	st := SessionState{HPCurrent: intp(3), HPTemp: 4, Session: Session{
		SlotsUsed: map[string]int{"1": 3}, HitDiceUsed: 4, Exhaustion: 2,
		DeathSaves: DeathSaves{Failures: 2}, Inspiration: true,
	}}
	st, _ = ApplySession(st, SessionOp{Rest: "long"}, lim)
	if st.HPCurrent != nil || st.HPTemp != 0 || len(st.SlotsUsed) != 0 || st.HitDiceUsed != 2 ||
		st.Exhaustion != 1 || st.DeathSaves.Failures != 0 || !st.Inspiration {
		t.Fatalf("descanso longo: %+v", st)
	}
}

func TestShortRestPactMagicOnly(t *testing.T) {
	st := SessionState{Session: Session{SlotsUsed: map[string]int{"2": 2}}}
	got, _ := ApplySession(st, SessionOp{Rest: "short"}, lim)
	if got.SlotsUsed["2"] != 2 {
		t.Error("descanso curto não devolve espaços de quem não é bruxo")
	}
	pact := lim
	pact.PactMagic = true
	got, _ = ApplySession(st, SessionOp{Rest: "short"}, pact)
	if len(got.SlotsUsed) != 0 {
		t.Error("bruxo recupera os espaços no descanso curto")
	}
}

func TestSessionValidation(t *testing.T) {
	cases := []SessionOp{
		{SlotsUsed: map[string]int{"1": 5}},    // só tem 4
		{SlotsUsed: map[string]int{"3": 1}},    // não tem 3º círculo
		{Conditions: []string{"on-fire"}},      // condição inventada
		{Exhaustion: intp(7)},                  // 0–6
		{HPCurrent: intp(31)},                  // acima do máximo
		{HitDiceUsed: intp(5)},                 // nível 4
		{DeathSaves: &DeathSaves{Failures: 4}}, // 0–3
		{Damage: -2},
		{Rest: "nap"},
	}
	for i, op := range cases {
		if _, err := ApplySession(SessionState{}, op, lim); err == nil {
			t.Errorf("caso %d deveria falhar: %+v", i, op)
		}
	}
	st, err := ApplySession(SessionState{}, SessionOp{Conditions: []string{"prone", "poisoned", "prone"}}, lim)
	if err != nil || len(st.Conditions) != 2 {
		t.Errorf("condições sem repetição: %v %v", st.Conditions, err)
	}
}

// Descanso curto com dados de vida: soma rolada + CON por dado, cura até o máximo.
func TestSpendHitDice(t *testing.T) {
	l := lim
	l.ConMod, l.HitDieMax = 2, 10
	st := SessionState{HPCurrent: intp(10)}
	got, err := ApplySession(st, SessionOp{Rest: "short", SpendHitDice: &HitDiceRoll{Count: 2, Roll: 9}}, l)
	if err != nil || hpOf(got) != 23 || got.HitDiceUsed != 2 { // 10 + 9 + 2×2
		t.Fatalf("pv=%d gastos=%d err=%v; quero 23 e 2", hpOf(got), got.HitDiceUsed, err)
	}
	for _, bad := range []HitDiceRoll{{Count: 3, Roll: 10}, {Count: 1, Roll: 11}, {Count: 2, Roll: 1}} {
		if _, err := ApplySession(got, SessionOp{SpendHitDice: &bad}, l); err == nil {
			t.Errorf("deveria recusar %+v (restam 2 dados d10)", bad)
		}
	}
	neg := l
	neg.ConMod = -3
	low, _ := ApplySession(SessionState{HPCurrent: intp(10)}, SessionOp{SpendHitDice: &HitDiceRoll{Count: 1, Roll: 1}}, neg)
	if hpOf(low) != 10 {
		t.Errorf("rolagem + CON negativa não tira PV: %d", hpOf(low))
	}
}

func TestAdjustHP(t *testing.T) {
	for _, c := range []struct{ cur, before, after, want int }{
		{5, 10, 18, 13},  // ganhou 8 de máximo
		{9, 18, 10, 9},   // baixou, ainda cabe
		{15, 18, 10, 10}, // baixou e passou do teto
		{0, 10, 18, 0},   // caído continua caído
	} {
		if got := AdjustHP(c.cur, c.before, c.after); got != c.want {
			t.Errorf("AdjustHP(%d, %d, %d) = %d, quero %d", c.cur, c.before, c.after, got, c.want)
		}
	}
}
