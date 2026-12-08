package httpapi

import (
	"context"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/auth"
	"rpgtable/internal/db/sqlc"
)

const sessionCookie = "rpg_session"

// User é quem está logado, guardado no context da requisição.
type User = sqlc.GetSessionUserRow

type ctxKey struct{}
type campaignKey struct{}

// Campaign é a campanha em que a pessoa está NESTA requisição, e se ela a mestra.
type Campaign = sqlc.GetCampaignRoleRow

func currentUser(r *http.Request) User {
	return r.Context().Value(ctxKey{}).(User)
}

// requireUser lê o cookie, busca a sessão no banco e coloca o usuário no context.
// Middleware = função que "embrulha" um handler e roda antes dele.
func (s *Server) requireUser(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie(sessionCookie)
		if err != nil {
			writeError(w, http.StatusUnauthorized, "faça login")
			return
		}
		u, err := s.queries.GetSessionUser(r.Context(), auth.HashToken(c.Value))
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusUnauthorized, "sessão expirada, faça login de novo")
			return
		}
		if err != nil {
			internalError(w, err)
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), ctxKey{}, u)))
	}
}

func (s *Server) requireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return s.requireUser(func(w http.ResponseWriter, r *http.Request) {
		if !currentUser(r).IsAdmin {
			writeError(w, http.StatusForbidden, "apenas o admin")
			return
		}
		next(w, r)
	})
}

// Cada pessoa entra na campanha que quiser (ADR 0039), então é a requisição que diz qual:
// o cabeçalho X-Campaign, que o front manda sempre, ou ?campaign= (o WebSocket do navegador
// não aceita cabeçalhos).

// findCampaign devolve a campanha pedida, se a pessoa estiver nela; ok=false = nenhuma.
func (s *Server) findCampaign(r *http.Request) (c Campaign, ok bool, err error) {
	raw := r.URL.Query().Get("campaign")
	if raw == "" {
		raw = r.Header.Get("X-Campaign")
	}
	id, valid := parseUUID(raw)
	if !valid {
		return c, false, nil
	}
	return s.campaignRole(r.Context(), id, currentUser(r).ID)
}

// campaignRole: ok=false quando a pessoa não está na campanha (ou ela não existe: de
// fora, as duas respostas são iguais).
func (s *Server) campaignRole(ctx context.Context, campaign, user pgtype.UUID) (c Campaign, ok bool, err error) {
	if !campaign.Valid {
		return c, false, nil
	}
	c, err = s.queries.GetCampaignRole(ctx, sqlc.GetCampaignRoleParams{ID: campaign, UserID: user})
	if errors.Is(err, pgx.ErrNoRows) {
		return c, false, nil
	}
	return c, err == nil, err
}

func currentCampaign(r *http.Request) Campaign {
	return r.Context().Value(campaignKey{}).(Campaign)
}

// withCampaign guarda a campanha achada por find no context, ou responde 404.
func (s *Server) withCampaign(find func(*http.Request) (Campaign, bool, error), missing string, next http.HandlerFunc) http.HandlerFunc {
	return s.requireUser(func(w http.ResponseWriter, r *http.Request) {
		c, ok, err := find(r)
		if err != nil {
			internalError(w, err)
			return
		}
		if !ok {
			writeError(w, http.StatusNotFound, missing)
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), campaignKey{}, c)))
	})
}

func onlyMaster(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !currentCampaign(r).Master {
			writeError(w, http.StatusForbidden, "apenas o mestre da campanha")
			return
		}
		next(w, r)
	}
}

// requireMember: logado e na campanha da requisição (jogando ou mestrando).
func (s *Server) requireMember(next http.HandlerFunc) http.HandlerFunc {
	return s.withCampaign(s.findCampaign, "entre em uma campanha primeiro", next)
}

// requireMaster: quem mestra a campanha da requisição.
func (s *Server) requireMaster(next http.HandlerFunc) http.HandlerFunc {
	return s.requireMember(onlyMaster(next))
}

// memberOf e masterOf: o mesmo, para as rotas /api/campaigns/{id}/…, que dizem a
// campanha no caminho.
func (s *Server) memberOf(next http.HandlerFunc) http.HandlerFunc {
	return s.withCampaign(func(r *http.Request) (Campaign, bool, error) {
		id, _ := parseUUID(r.PathValue("id"))
		return s.campaignRole(r.Context(), id, currentUser(r).ID)
	}, "campanha não encontrada", next)
}

func (s *Server) masterOf(next http.HandlerFunc) http.HandlerFunc {
	return s.memberOf(onlyMaster(next))
}
