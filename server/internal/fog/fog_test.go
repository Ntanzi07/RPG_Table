package fog

import "testing"

func TestRevealEncodeDecode(t *testing.T) {
	s := New()
	s.Reveal(Rect{C1: 2, R1: 1, C2: 4, R2: 2}) // 3×2
	s.Reveal(Rect{C1: 5, R1: 1, C2: 5, R2: 1}) // emenda na faixa da linha 1
	if got, want := string(s.Encode()), "[[1,2,5],[2,2,4]]"; got != want {
		t.Fatalf("Encode = %s, quero %s", got, want)
	}
	d, err := Decode(s.Encode())
	if err != nil || d.Len() != s.Len() || !d.Has(Cell{5, 1}) || d.Has(Cell{5, 2}) {
		t.Fatalf("Decode não reproduz o conjunto (len %d vs %d)", d.Len(), s.Len())
	}
}

func TestCoverSplitsRun(t *testing.T) {
	s := New()
	s.Reveal(Rect{C1: 0, R1: 0, C2: 9, R2: 0})
	s.Cover(Rect{C1: 4, R1: 0, C2: 5, R2: 3})
	if got := string(s.Encode()); got != "[[0,0,3],[0,6,9]]" {
		t.Fatalf("Encode = %s", got)
	}
}

func TestClipAndNormalize(t *testing.T) {
	r, ok := Rect{C1: 30, R1: 5, C2: -10, R2: 2}.Clip(20, 15)
	if !ok || r != (Rect{C1: -1, R1: 2, C2: 19, R2: 5}) {
		t.Fatalf("Clip = %+v %v", r, ok)
	}
	if _, ok := (Rect{C1: 25, R1: 0, C2: 30, R2: 1}).Clip(20, 15); ok {
		t.Fatal("retângulo todo fora do mapa deveria sumir")
	}
}

func TestAnyRevealedLargeToken(t *testing.T) {
	s := New()
	s.Reveal(Rect{C1: 3, R1: 3, C2: 3, R2: 3})
	if !s.AnyRevealed(Cell{2, 2}, 2) { // ogro em 2,2 ocupa 2..3 × 2..3 → toca o 3,3
		t.Fatal("token Grande com um quadrado revelado deveria aparecer")
	}
	if s.AnyRevealed(Cell{0, 0}, 2) {
		t.Fatal("token inteiro na névoa não deveria aparecer")
	}
}
