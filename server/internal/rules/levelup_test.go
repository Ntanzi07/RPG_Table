package rules

import "testing"

func TestLevelUp(t *testing.T) {
	in := []ClassLevel{{Class: "fighter", Level: 3}, {Class: "wizard", Level: 1}}
	out, total, err := LevelUp(in, "")
	if err != nil || out[0].Level != 4 || out[1].Level != 1 || total != 5 {
		t.Fatalf("primeira classe: %+v %d %v", out, total, err)
	}
	if in[0].Level != 3 {
		t.Fatal("não pode mexer na lista de entrada")
	}
	out, total, err = LevelUp(in, "wizard")
	if err != nil || out[1].Level != 2 || total != 5 {
		t.Fatalf("classe escolhida: %+v %d %v", out, total, err)
	}
	if _, _, err := LevelUp(in, "rogue"); err == nil {
		t.Fatal("classe que não tem deveria falhar")
	}
	if _, _, err := LevelUp([]ClassLevel{{Class: "fighter", Level: 20}}, ""); err == nil {
		t.Fatal("nível 20 deveria falhar")
	}
	if _, _, err := LevelUp(nil, ""); err == nil {
		t.Fatal("sem classe deveria falhar")
	}
}

func TestLevelUpSeen(t *testing.T) {
	st := SessionState{Session: Session{LevelUp: &LevelUpNote{Class: "fighter", From: 1, To: 2}}}
	out, err := ApplySession(st, SessionOp{LevelUpSeen: true}, Limits{HPMax: 10, Level: 2})
	if err != nil || out.LevelUp != nil {
		t.Fatalf("o aviso deveria sumir: %+v %v", out.LevelUp, err)
	}
}
