package httpapi

import (
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
)

func TestMoveID(t *testing.T) {
	id := func(b byte) pgtype.UUID { return pgtype.UUID{Bytes: [16]byte{b}, Valid: true} }
	order := func(ids []pgtype.UUID) []byte {
		out := []byte{}
		for _, x := range ids {
			out = append(out, x.Bytes[0])
		}
		return out
	}
	cases := []struct {
		name string
		move byte
		dir  int
		want string
	}{
		{"sobe do meio", 2, -1, "\x02\x01\x03"},
		{"desce do meio", 2, 1, "\x01\x03\x02"},
		{"primeiro não sobe", 1, -1, "\x01\x02\x03"},
		{"último não desce", 3, 1, "\x01\x02\x03"},
		{"id que não está na lista", 9, 1, "\x01\x02\x03"},
	}
	for _, c := range cases {
		got := order(moveID([]pgtype.UUID{id(1), id(2), id(3)}, id(c.move), c.dir))
		if string(got) != c.want {
			t.Errorf("%s: ordem %v, queria %v", c.name, got, []byte(c.want))
		}
	}
}
