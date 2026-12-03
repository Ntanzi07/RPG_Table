package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/rules"
)

// PATCH /api/characters/{id} — edição direto na ficha (ADR 0031). Só o "caderno" do jogador:
// nome, alinhamento, inventário, moedas e os textos. Campo ausente = não mexe. Diferente do PUT
// (ficha inteira), nunca sobrescreve PV, nível ou sessão que o mestre mudou enquanto isso.
type notebookPatch struct {
	Name        *string        `json:"name"`
	Alignment   *string        `json:"alignment"`
	Inventory   *[]rules.Item  `json:"inventory"`
	Currency    map[string]int `json:"currency"`
	Story       *string        `json:"story"`
	Appearance  *string        `json:"appearance"`
	Personality *string        `json:"personality"`
	Notes       *string        `json:"notes"`
}

var coinKinds = map[string]bool{"cp": true, "sp": true, "ep": true, "gp": true, "pp": true}

const maxNotebookText = 20000 // caracteres por texto (história, notas…)

// checkNotebook valida e normaliza o pedido; devolve a mensagem de erro para o jogador.
func checkNotebook(p *notebookPatch) string {
	if p.Name != nil {
		n := strings.TrimSpace(*p.Name)
		if c := utf8.RuneCountInString(n); c < 1 || c > 60 {
			return "o personagem precisa de um nome (até 60 caracteres)"
		}
		p.Name = &n
	}
	if p.Alignment != nil && utf8.RuneCountInString(*p.Alignment) > 40 {
		return "alinhamento longo demais"
	}
	if p.Inventory != nil {
		if len(*p.Inventory) > 500 {
			return "inventário grande demais"
		}
		for i, it := range *p.Inventory {
			if it.Kind != "equipment" && it.Kind != "magic-items" {
				return fmt.Sprintf("item %d: tipo inválido", i+1)
			}
			if it.Slug == "" {
				return fmt.Sprintf("item %d: sem referência no compêndio", i+1)
			}
			if it.Qty < 1 || it.Qty > 9999 {
				return fmt.Sprintf("%s: quantidade entre 1 e 9999", it.Name)
			}
			if utf8.RuneCountInString(it.Notes) > 200 {
				return fmt.Sprintf("%s: anotação longa demais", it.Name)
			}
		}
	}
	for k, v := range p.Currency {
		if !coinKinds[k] {
			return "moeda desconhecida: " + k
		}
		if v < 0 || v > 9_999_999 {
			return "moedas: valor entre 0 e 9.999.999"
		}
	}
	for _, t := range []*string{p.Story, p.Appearance, p.Personality, p.Notes} {
		if t != nil && utf8.RuneCountInString(*t) > maxNotebookText {
			return "texto longo demais (máx. 20 mil caracteres)"
		}
	}
	return ""
}

func (s *Server) handlePatchCharacter(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	if !s.canEdit(currentUser(r), c.OwnerID) {
		writeError(w, http.StatusForbidden, "só o dono da ficha ou o mestre podem editar")
		return
	}
	var p notebookPatch
	if !readJSON(w, r, &p) {
		return
	}
	if msg := checkNotebook(&p); msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	text := func(v *string) pgtype.Text {
		if v == nil {
			return pgtype.Text{}
		}
		return pgtype.Text{String: *v, Valid: true}
	}
	params := sqlc.PatchCharacterNotebookParams{
		ID: c.ID, Name: text(p.Name), Alignment: text(p.Alignment),
		Story: text(p.Story), Appearance: text(p.Appearance), Personality: text(p.Personality), Notes: text(p.Notes),
	}
	if p.Inventory != nil {
		params.Inventory, _ = json.Marshal(*p.Inventory)
	}
	if p.Currency != nil {
		params.Currency, _ = json.Marshal(p.Currency)
	}
	if err := s.queries.PatchCharacterNotebook(r.Context(), params); err != nil {
		internalError(w, err)
		return
	}
	if p.Name != nil {
		s.publishTable(r.Context()) // o nome do token na mesa acompanha
	}
	s.publishHero(c.ID)
	s.handleGetCharacter(w, r) // devolve a ficha atualizada
}
