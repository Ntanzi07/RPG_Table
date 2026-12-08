package httpapi

import (
	"context"
	"errors"
	"math/rand/v2"
	"net/http"
	"sort"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
)

// Combate no mapa (ADR 0044): ordem de iniciativa, turno e rodada. Uma rota só:
//
//	POST /api/maps/{id}/combat {"op": "roll"|"start"|"next"|"prev"|"end", "tokenId": "..."}
//
// roll com tokenId rola só aquele; sem, todo monstro que ainda não tem iniciativa.
// Os jogadores rolam os próprios dados: o mestre digita (PATCH do token).

type fighter struct {
	ID         string
	Initiative int
	Hero       bool
	Down       bool // monstro com 0 PV: continua na lista, mas não tem turno
}

// turnOrder: maior iniciativa primeiro; no empate, herói antes de monstro e depois
// quem entrou antes no mapa (a lista já vem nessa ordem). O front repete esta regra.
func turnOrder(tokens []tokenOut) []fighter {
	var out []fighter
	for _, t := range tokens {
		if t.Initiative != nil {
			out = append(out, fighter{ID: t.ID, Initiative: *t.Initiative, Hero: t.Kind == "character", Down: t.Down})
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Initiative != out[j].Initiative {
			return out[i].Initiative > out[j].Initiative
		}
		return out[i].Hero && !out[j].Hero
	})
	return out
}

// stepTurn anda um turno (dir 1 ou -1), pulando quem caiu. Passou do último: rodada
// nova. Antes do primeiro turno da primeira rodada não há para onde voltar.
func stepTurn(order []fighter, current string, round, dir int) (string, int) {
	i := -1
	for k, f := range order {
		if f.ID == current {
			i = k
		}
	}
	if i < 0 {
		dir = 1
	}
	r := round
	for range order {
		i += dir
		if i >= len(order) {
			i, r = 0, r+1
		}
		if i < 0 {
			if r <= 1 {
				return current, round
			}
			i, r = len(order)-1, r-1
		}
		if !order[i].Down {
			return order[i].ID, r
		}
	}
	return current, round
}

func (s *Server) handleCombat(w http.ResponseWriter, r *http.Request) {
	loaded, ok := s.loadMap(w, r)
	if !ok {
		return
	}
	var in struct {
		Op      string `json:"op"`
		TokenID string `json:"tokenId"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	ctx := r.Context()
	var badReq string
	fail := func(msg string) error { badReq = msg; return errBadRequest }

	// A linha do mapa fica travada: dois cliques rápidos em "Próximo" andam dois turnos.
	err := s.inTx(ctx, func(q *sqlc.Queries) error {
		m, err := q.GetMapForUpdate(ctx, loaded.ID)
		if err != nil {
			return err
		}
		tokens, err := s.masterTokens(ctx, q, m.ID)
		if err != nil {
			return err
		}
		turn, round := "", int(m.CombatRound)
		if m.TurnTokenID.Valid {
			turn = m.TurnTokenID.String()
		}
		switch in.Op {
		case "roll":
			for _, t := range tokens {
				one := in.TokenID != "" && t.ID == in.TokenID && t.Kind != "marker"
				all := in.TokenID == "" && t.Kind == "monster" && t.Initiative == nil
				if !one && !all {
					continue
				}
				id, _ := parseUUID(t.ID)
				v := rand.IntN(20) + 1 + t.InitBonus
				if err := q.SetTokenInitiative(ctx, sqlc.SetTokenInitiativeParams{ID: id, Initiative: pgtype.Int4{Int32: int32(v), Valid: true}}); err != nil {
					return err
				}
			}
			return nil
		case "start":
			if round > 0 {
				return nil // já começou (duplo clique)
			}
			turn, round = stepTurn(turnOrder(tokens), "", 1, 1)
			if turn == "" {
				return fail("ninguém tem iniciativa ainda")
			}
		case "next", "prev":
			if round == 0 {
				return fail("o combate não começou")
			}
			dir := 1
			if in.Op == "prev" {
				dir = -1
			}
			turn, round = stepTurn(turnOrder(tokens), turn, round, dir)
		case "end":
			turn, round = "", 0
			if err := q.ClearInitiatives(ctx, m.ID); err != nil {
				return err
			}
		default:
			return fail("operação de combate inválida")
		}
		return setTurn(ctx, q, m.ID, turn, round)
	})
	switch {
	case errors.Is(err, errBadRequest):
		writeError(w, http.StatusBadRequest, badReq)
		return
	case errors.Is(err, pgx.ErrNoRows):
		writeError(w, http.StatusNotFound, "mapa não encontrado")
		return
	case err != nil:
		internalError(w, err)
		return
	}
	s.publishIfActive(ctx, loaded.CampaignID, loaded.ID)
	m, err := s.queries.GetMap(ctx, loaded.ID)
	var tokens []tokenOut
	if err == nil {
		tokens, err = s.masterTokens(ctx, s.queries, m.ID)
	}
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"combatRound": m.CombatRound, "turnTokenId": m.TurnTokenID, "tokens": tokens})
}

func setTurn(ctx context.Context, q *sqlc.Queries, mapID pgtype.UUID, turn string, round int) error {
	id, _ := parseUUID(turn) // "" = ninguém (NULL)
	return q.SetMapTurn(ctx, sqlc.SetMapTurnParams{ID: mapID, CombatRound: int32(round), TurnTokenID: id})
}

// passTurn: quem está saindo da ordem tinha a vez? Passa para o próximo antes.
func (s *Server) passTurn(ctx context.Context, q *sqlc.Queries, mapID, leaving pgtype.UUID) error {
	m, err := q.GetMapForUpdate(ctx, mapID)
	if err != nil || m.TurnTokenID != leaving || !leaving.Valid {
		return err
	}
	tokens, err := listTokens(ctx, q, mapID)
	if err != nil {
		return err
	}
	turn, round := stepTurn(turnOrder(tokens), leaving.String(), int(m.CombatRound), 1)
	if turn == leaving.String() { // era o único de pé
		turn, round = "", int(m.CombatRound)
	}
	return setTurn(ctx, q, mapID, turn, round)
}

type tokenCombat struct {
	damage, heal, hpMax, initiative *int
	clearInitiative                 bool
}

// updateTokenCombat grava PV e iniciativa de um token. false = já respondeu com erro.
func (s *Server) updateTokenCombat(w http.ResponseWriter, r *http.Request, m sqlc.Map, t sqlc.MapToken, in tokenCombat) bool {
	ctx := r.Context()
	bad := func(msg string) bool { writeError(w, http.StatusBadRequest, msg); return false }
	for _, v := range []*int{in.damage, in.heal, in.hpMax} {
		if v != nil && (*v < 1 || *v > 9999) {
			return bad("use um número de 1 a 9999")
		}
		if v != nil && t.Kind != "monster" {
			return bad("só monstro tem PV no mapa; o herói usa a ficha")
		}
	}
	if in.initiative != nil && (*in.initiative < -20 || *in.initiative > 99) {
		return bad("iniciativa de -20 a 99")
	}
	if in.initiative != nil && t.Kind == "marker" {
		return bad("marcador não entra na iniciativa")
	}
	err := s.inTx(ctx, func(q *sqlc.Queries) error {
		if in.hpMax != nil {
			if err := q.SetTokenMaxHP(ctx, sqlc.SetTokenMaxHPParams{ID: t.ID, HpMax: int32(*in.hpMax)}); err != nil {
				return err
			}
		}
		if in.damage != nil || in.heal != nil {
			tokens, err := listTokens(ctx, q, m.ID)
			if err != nil {
				return err
			}
			hpMax, delta := 0, 0
			for _, x := range tokens {
				if x.ID == t.ID.String() {
					hpMax = x.hpMax
				}
			}
			if hpMax == 0 {
				return errBadRequest
			}
			if in.damage != nil {
				delta -= *in.damage
			}
			if in.heal != nil {
				delta += *in.heal
			}
			if err := q.ChangeTokenHP(ctx, sqlc.ChangeTokenHPParams{ID: t.ID, HpMax: int32(hpMax), Delta: int32(delta)}); err != nil {
				return err
			}
		}
		switch {
		case in.clearInitiative:
			if err := s.passTurn(ctx, q, m.ID, t.ID); err != nil {
				return err
			}
			return q.SetTokenInitiative(ctx, sqlc.SetTokenInitiativeParams{ID: t.ID})
		case in.initiative != nil:
			return q.SetTokenInitiative(ctx, sqlc.SetTokenInitiativeParams{ID: t.ID, Initiative: pgtype.Int4{Int32: int32(*in.initiative), Valid: true}})
		}
		return nil
	})
	if errors.Is(err, errBadRequest) {
		return bad("este monstro não tem PV na ficha: defina o máximo primeiro")
	}
	if err != nil {
		internalError(w, err)
		return false
	}
	return true
}
