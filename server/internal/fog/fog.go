// Package fog é a névoa de guerra (ADR 0021): o conjunto de quadrados do grid
// que o mestre JÁ REVELOU. Tudo fora dele está coberto.
//
// No banco vai como "faixas por linha" — [[linha, colInicial, colFinal], ...] —
// porque o mestre revela áreas retangulares: uma sala 8×6 vira 6 faixas, não
// 48 quadrados. Em memória é um map de quadrados (simples de consultar).
package fog

import (
	"encoding/json"
	"sort"
)

type Cell struct{ Col, Row int32 }

// Rect é um retângulo de quadrados, inclusive nas duas pontas.
type Rect struct {
	C1 int32 `json:"c1"`
	R1 int32 `json:"r1"`
	C2 int32 `json:"c2"`
	R2 int32 `json:"r2"`
}

// Normalize garante C1 ≤ C2 e R1 ≤ R2 (o mestre pode arrastar em qualquer direção).
func (r Rect) Normalize() Rect {
	if r.C1 > r.C2 {
		r.C1, r.C2 = r.C2, r.C1
	}
	if r.R1 > r.R2 {
		r.R1, r.R2 = r.R2, r.R1
	}
	return r
}

// Clip corta o retângulo aos limites do grid: colunas -1..cols-1, linhas -1..rows-1
// (o -1 é a faixa que sobra antes do deslocamento do grid). ok=false se não sobrou nada.
func (r Rect) Clip(cols, rows int32) (Rect, bool) {
	r = r.Normalize()
	r.C1, r.R1 = max(r.C1, -1), max(r.R1, -1)
	r.C2, r.R2 = min(r.C2, cols-1), min(r.R2, rows-1)
	return r, r.C1 <= r.C2 && r.R1 <= r.R2
}

type Set struct{ cells map[Cell]struct{} }

func New() *Set { return &Set{cells: map[Cell]struct{}{}} }

func (s *Set) Len() int { return len(s.cells) }

func (s *Set) Has(c Cell) bool { _, ok := s.cells[c]; return ok }

func (s *Set) Reveal(r Rect) {
	for row := r.R1; row <= r.R2; row++ {
		for col := r.C1; col <= r.C2; col++ {
			s.cells[Cell{col, row}] = struct{}{}
		}
	}
}

func (s *Set) Cover(r Rect) {
	for row := r.R1; row <= r.R2; row++ {
		for col := r.C1; col <= r.C2; col++ {
			delete(s.cells, Cell{col, row})
		}
	}
}

func (s *Set) Clear() { clear(s.cells) }

// AnyRevealed: algum quadrado de um token (size×size a partir de c) está revelado?
// Um dragão meio dentro, meio fora da névoa aparece — dá para ver a cauda.
func (s *Set) AnyRevealed(c Cell, size int16) bool {
	for dr := int32(0); dr < int32(size); dr++ {
		for dc := int32(0); dc < int32(size); dc++ {
			if s.Has(Cell{c.Col + dc, c.Row + dr}) {
				return true
			}
		}
	}
	return false
}

// Encode gera as faixas por linha, ordenadas (mesmo conjunto = mesmo JSON).
func (s *Set) Encode() []byte {
	cells := make([]Cell, 0, len(s.cells))
	for c := range s.cells {
		cells = append(cells, c)
	}
	sort.Slice(cells, func(i, j int) bool {
		if cells[i].Row != cells[j].Row {
			return cells[i].Row < cells[j].Row
		}
		return cells[i].Col < cells[j].Col
	})
	runs := make([][3]int32, 0)
	for _, c := range cells {
		if n := len(runs); n > 0 && runs[n-1][0] == c.Row && runs[n-1][2] == c.Col-1 {
			runs[n-1][2] = c.Col // continua a faixa
			continue
		}
		runs = append(runs, [3]int32{c.Row, c.Col, c.Col})
	}
	b, _ := json.Marshal(runs)
	return b
}

func Decode(raw []byte) (*Set, error) {
	s := New()
	if len(raw) == 0 {
		return s, nil
	}
	var runs [][3]int32
	if err := json.Unmarshal(raw, &runs); err != nil {
		return nil, err
	}
	for _, r := range runs {
		s.Reveal(Rect{C1: r[1], R1: r[0], C2: r[2], R2: r[0]})
	}
	return s, nil
}
