package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/uploads"
)

// Tokens no mapa (ADR 0020). Só o mestre cria/move/apaga; a mesa recebe pelo
// WebSocket (publishTable). Posição em quadrados: (col, row).

type tokenOut struct {
	ID            string `json:"id"`
	MapID         string `json:"mapId"`
	Kind          string `json:"kind"` // character | monster | marker
	CharacterID   string `json:"characterId,omitempty"`
	MonsterSlug   string `json:"monsterSlug,omitempty"`
	MonsterSource string `json:"monsterSource,omitempty"`
	Label         string `json:"label"`
	Size          int16  `json:"size"` // em quadrados
	Col           int32  `json:"col"`
	Row           int32  `json:"row"`
	Hidden        bool   `json:"hidden"`
	PhotoURL      string `json:"photoUrl,omitempty"`
	// recorte do retrato (ADR 0046)
	PhotoCrop json.RawMessage `json:"photoCrop,omitempty"`
	// Deslocamento em pés (limite do arraste no controle do mestre).
	// Só preenchido por withMasterInfo nas respostas do MESTRE; 0 = desconhecido (move livre).
	Speed int `json:"speed,omitempty"`

	// Combate (ADR 0044). Iniciativa e "caído" a mesa vê; PV e bônus, só o mestre (withMasterInfo).
	Initiative *int `json:"initiative,omitempty"`
	Down       bool `json:"down,omitempty"` // monstro com 0 PV
	HP         int  `json:"hp"`
	HPMax      int  `json:"hpMax,omitempty"` // 0 = desconhecido (marcador, herói, monstro sem ficha)
	InitBonus  int  `json:"initBonus,omitempty"`

	hp, hpMax    int
	monsterDex   string
	monsterSpeed string // JSON do compêndio ({"walk": "30 ft.", ...}); não vai para o cliente
}

func listTokens(ctx context.Context, q *sqlc.Queries, mapID pgtype.UUID) ([]tokenOut, error) {
	rows, err := q.ListTokens(ctx, mapID)
	if err != nil {
		return nil, err
	}
	out := make([]tokenOut, 0, len(rows))
	for _, t := range rows {
		o := tokenOut{
			ID: t.ID.String(), MapID: t.MapID.String(), Kind: t.Kind,
			MonsterSlug: t.MonsterSlug.String, MonsterSource: t.MonsterSource.String,
			Label: t.Label, Size: t.Size, Col: t.Col, Row: t.Row, Hidden: t.Hidden,
			monsterSpeed: t.MonsterSpeed, monsterDex: t.MonsterDex,
		}
		if t.Initiative.Valid {
			v := int(t.Initiative.Int32)
			o.Initiative = &v
		}
		if t.Kind == "monster" {
			o.hpMax = number(t.MonsterHp)
			if t.HpMax.Valid {
				o.hpMax = int(t.HpMax.Int32)
			}
			o.hp = o.hpMax
			if t.HpCurrent.Valid {
				o.hp = min(o.hpMax, int(t.HpCurrent.Int32))
			}
			o.Down = o.hpMax > 0 && o.hp == 0
		}
		if t.CharacterID.Valid {
			o.CharacterID = t.CharacterID.String()
			o.Label = t.CharacterName.String // sempre o nome atual da ficha
			if t.CharacterPhoto.Valid && t.CharacterPhoto.String != "" {
				o.PhotoURL, o.PhotoCrop = uploads.URL(t.CharacterPhoto.String), t.CharacterPhotoCrop
			}
		}
		out = append(out, o)
	}
	return out, nil
}

// masterTokens: os tokens do mapa com o que só o mestre vê.
func (s *Server) masterTokens(ctx context.Context, q *sqlc.Queries, mapID pgtype.UUID) ([]tokenOut, error) {
	tokens, err := listTokens(ctx, q, mapID)
	if err != nil {
		return nil, err
	}
	return s.withMasterInfo(ctx, q, tokens)
}

// withMasterInfo preenche PV, bônus de iniciativa e o deslocamento de cada token
// (só para o mestre: os números do monstro não vão para a mesa). Deslocamento:
//   - personagem: o que o motor calcula da ficha (Computed.Speed);
//   - monstro: o do compêndio (andar; se não anda, o maior que tiver — voo, natação…);
//   - marcador ou sem dado: 0 = move livre.
//
// Calcula a ficha a cada chamada: são poucos personagens por mapa e assim a
// velocidade nunca fica velha (mudou a raça na ficha → muda aqui).
func (s *Server) withMasterInfo(ctx context.Context, q *sqlc.Queries, tokens []tokenOut) ([]tokenOut, error) {
	for i := range tokens {
		t := &tokens[i]
		switch t.Kind {
		case "monster":
			t.Speed = monsterSpeed(t.monsterSpeed)
			t.HP, t.HPMax = t.hp, t.hpMax
			if dex := number(t.monsterDex); dex > 0 {
				t.InitBonus = dex/2 - 5
			}
		case "character":
			id, ok := parseUUID(t.CharacterID)
			if !ok {
				continue
			}
			c, err := q.GetCharacter(ctx, id)
			if errors.Is(err, pgx.ErrNoRows) {
				continue
			} else if err != nil {
				return nil, err
			}
			comp := s.rulesFor(c.CampaignID).Compute(rowToInput(c).Sheet)
			t.Speed, t.InitBonus = comp.Speed, comp.Initiative
		}
	}
	return tokens, nil
}

// monsterSpeed lê {"walk": "30 ft.", "fly": "60 ft. (hover)"} → 30.
// Sem andar (fantasma: walk 0, fly 40) usa o maior dos outros.
func monsterSpeed(raw string) int {
	var m map[string]any
	if raw == "" || json.Unmarshal([]byte(raw), &m) != nil {
		return 0
	}
	feet := func(v any) int {
		n, _ := strconv.Atoi(leadingDigits.FindString(strings.TrimSpace(fmt.Sprint(v))))
		return n
	}
	if w := feet(m["walk"]); w > 0 {
		return w
	}
	best := 0
	for k, v := range m {
		if k != "hover" {
			best = max(best, feet(v))
		}
	}
	return best
}

var leadingDigits = regexp.MustCompile(`^\d+`)

// number lê um número do JSON do compêndio ("7", "7 (2d6)"); 0 = não tem.
func number(s string) int {
	n, _ := strconv.Atoi(leadingDigits.FindString(strings.TrimSpace(s)))
	return n
}

// Tamanhos do 5e → quadrados ocupados (Miúdo e Pequeno ocupam 1 na prática).
var sizeCells = map[string]int16{"tiny": 1, "small": 1, "medium": 1, "large": 2, "huge": 3, "gargantuan": 4}

// POST /api/maps/{id}/tokens
func (s *Server) handleCreateToken(w http.ResponseWriter, r *http.Request) {
	m, ok := s.loadMap(w, r)
	if !ok {
		return
	}
	var in struct {
		Kind          string `json:"kind"`
		CharacterID   string `json:"characterId"`
		MonsterSlug   string `json:"monsterSlug"`
		MonsterSource string `json:"monsterSource"`
		Label         string `json:"label"`
		Col           int32  `json:"col"`
		Row           int32  `json:"row"`
		Hidden        bool   `json:"hidden"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	if !inBounds(m, in.Col, in.Row) {
		writeError(w, http.StatusBadRequest, "posição fora do mapa")
		return
	}
	p := sqlc.CreateTokenParams{MapID: m.ID, Kind: in.Kind, Size: 1, Col: in.Col, Row: in.Row, Hidden: in.Hidden}

	switch in.Kind {
	case "character":
		id, ok := parseUUID(in.CharacterID)
		if !ok {
			writeError(w, http.StatusBadRequest, "ficha inválida")
			return
		}
		c, err := s.queries.GetCharacter(r.Context(), id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && c.CampaignID != m.CampaignID) {
			writeError(w, http.StatusBadRequest, "essa ficha não está nesta campanha")
			return
		} else if err != nil {
			internalError(w, err)
			return
		}
		p.CharacterID, p.Label = id, c.Name

	case "monster":
		mon, err := s.queries.GetMonsterForToken(r.Context(), sqlc.GetMonsterForTokenParams{Slug: in.MonsterSlug, Source: in.MonsterSource, Campaign: m.CampaignID})
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusBadRequest, "monstro não encontrado no compêndio")
			return
		} else if err != nil {
			internalError(w, err)
			return
		}
		n, err := s.queries.CountMonsterTokens(r.Context(), sqlc.CountMonsterTokensParams{MapID: m.ID, MonsterSlug: pgtype.Text{String: in.MonsterSlug, Valid: true}})
		if err != nil {
			internalError(w, err)
			return
		}
		p.Label = mon.Name
		if n > 0 { // o segundo goblin vira "Goblin 2" (o primeiro fica só "Goblin")
			p.Label = fmt.Sprintf("%s %d", mon.Name, n+1)
		}
		if c, ok := sizeCells[strings.ToLower(mon.Size)]; ok {
			p.Size = c
		}
		p.MonsterSlug = pgtype.Text{String: in.MonsterSlug, Valid: true}
		p.MonsterSource = pgtype.Text{String: in.MonsterSource, Valid: true}

	case "marker": // marcador livre: "baú", "armadilha", "X"
		p.Label = strings.TrimSpace(in.Label)
		if !validLabel(p.Label) {
			writeError(w, http.StatusBadRequest, "o marcador precisa de um nome (até 60 caracteres)")
			return
		}

	default:
		writeError(w, http.StatusBadRequest, "tipo de token inválido")
		return
	}

	if _, err := s.queries.CreateToken(r.Context(), p); err != nil {
		internalError(w, err)
		return
	}
	s.afterTokenChange(w, r, m.ID)
}

// PATCH /api/tokens/{id} — só os campos enviados mudam (mover = {col,row}).
func (s *Server) handleUpdateToken(w http.ResponseWriter, r *http.Request) {
	t, m, ok := s.loadToken(w, r)
	if !ok {
		return
	}
	var in struct {
		Label  *string `json:"label"`
		Size   *int16  `json:"size"`
		Col    *int32  `json:"col"`
		Row    *int32  `json:"row"`
		Hidden *bool   `json:"hidden"`
		// combate (ADR 0044)
		Damage          *int `json:"damage"`
		Heal            *int `json:"heal"`
		HPMax           *int `json:"hpMax"`
		Initiative      *int `json:"initiative"`
		ClearInitiative bool `json:"clearInitiative"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	p := sqlc.UpdateTokenParams{ID: t.ID, Label: t.Label, Size: t.Size, Col: t.Col, Row: t.Row, Hidden: t.Hidden}
	if in.Label != nil {
		p.Label = strings.TrimSpace(*in.Label)
		if !validLabel(p.Label) {
			writeError(w, http.StatusBadRequest, "nome inválido (1 a 60 caracteres)")
			return
		}
	}
	if in.Size != nil {
		if *in.Size < 1 || *in.Size > 6 {
			writeError(w, http.StatusBadRequest, "tamanho deve ser de 1 a 6 quadrados")
			return
		}
		p.Size = *in.Size
	}
	if in.Col != nil {
		p.Col = *in.Col
	}
	if in.Row != nil {
		p.Row = *in.Row
	}
	if in.Hidden != nil {
		p.Hidden = *in.Hidden
	}
	if (in.Col != nil || in.Row != nil) && !inBounds(m, p.Col, p.Row) {
		writeError(w, http.StatusBadRequest, "posição fora do mapa")
		return
	}
	if in.Damage != nil || in.Heal != nil || in.HPMax != nil || in.Initiative != nil || in.ClearInitiative {
		if !s.updateTokenCombat(w, r, m, t, tokenCombat{in.Damage, in.Heal, in.HPMax, in.Initiative, in.ClearInitiative}) {
			return
		}
	}
	if in.Label != nil || in.Size != nil || in.Col != nil || in.Row != nil || in.Hidden != nil {
		if _, err := s.queries.UpdateToken(r.Context(), p); err != nil {
			internalError(w, err)
			return
		}
	}
	s.afterTokenChange(w, r, t.MapID)
}

func (s *Server) handleDeleteToken(w http.ResponseWriter, r *http.Request) {
	t, m, ok := s.loadToken(w, r)
	if !ok {
		return
	}
	var mapID pgtype.UUID
	err := s.inTx(r.Context(), func(q *sqlc.Queries) error {
		if err := s.passTurn(r.Context(), q, m.ID, t.ID); err != nil { // era a vez dele: passa adiante
			return err
		}
		var err error
		mapID, err = q.DeleteToken(r.Context(), t.ID)
		return err
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "token não encontrado")
		return
	} else if err != nil {
		internalError(w, err)
		return
	}
	s.afterTokenChange(w, r, mapID)
}

// afterTokenChange: avisa a mesa (se for o mapa dela) e devolve a lista nova
// de tokens do mapa — o controle do mestre substitui a dele por esta.
func (s *Server) afterTokenChange(w http.ResponseWriter, r *http.Request, mapID pgtype.UUID) {
	s.publishIfActive(r.Context(), currentCampaign(r).ID, mapID)
	tokens, err := s.masterTokens(r.Context(), s.queries, mapID)
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, tokens)
}

// loadToken: o token e o mapa dele, se forem da campanha da requisição.
func (s *Server) loadToken(w http.ResponseWriter, r *http.Request) (t sqlc.MapToken, m sqlc.Map, ok bool) {
	id, valid := parseUUID(r.PathValue("id"))
	if !valid {
		writeError(w, http.StatusBadRequest, "id inválido")
		return t, m, false
	}
	t, err := s.queries.GetToken(r.Context(), id)
	if err == nil {
		m, err = s.queries.GetMap(r.Context(), t.MapID)
	}
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && m.CampaignID != currentCampaign(r).ID) {
		writeError(w, http.StatusNotFound, "token não encontrado")
		return t, m, false
	} else if err != nil {
		internalError(w, err)
		return t, m, false
	}
	return t, m, true
}

func validLabel(s string) bool { n := utf8.RuneCountInString(s); return n >= 1 && n <= 60 }

// inBounds: o quadrado está (ao menos em parte) dentro da imagem?
// col -1 existe quando o grid tem deslocamento (sobra uma faixa à esquerda).
func inBounds(m sqlc.Map, col, row int32) bool {
	cols, rows := gridDims(m)
	return col >= -1 && row >= -1 && col < cols && row < rows
}

// gridDims: quantas colunas/linhas (a partir da 0) cabem na imagem, contando
// o quadrado cortado na borda direita/de baixo.
func gridDims(m sqlc.Map) (cols, rows int32) {
	cols = int32(math.Ceil(float64(float32(m.Width)-m.GridOffsetX) / float64(m.GridSize)))
	rows = int32(math.Ceil(float64(float32(m.Height)-m.GridOffsetY) / float64(m.GridSize)))
	return cols, rows
}
