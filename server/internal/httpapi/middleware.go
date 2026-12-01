package httpapi

import (
	"context"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"rpgtable/internal/auth"
	"rpgtable/internal/db/sqlc"
)

const sessionCookie = "rpg_session"

// User é quem está logado, guardado no context da requisição.
type User = sqlc.GetSessionUserRow

type ctxKey struct{}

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

// requireMaster será usado a partir das partes de fichas e mapas.
func (s *Server) requireMaster(next http.HandlerFunc) http.HandlerFunc {
	return s.requireUser(func(w http.ResponseWriter, r *http.Request) {
		if !currentUser(r).IsMaster {
			writeError(w, http.StatusForbidden, "apenas o mestre")
			return
		}
		next(w, r)
	})
}
