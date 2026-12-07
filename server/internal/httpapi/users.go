package httpapi

import (
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
)

// Rotas do ADMIN: gerenciar contas e escolher o mestre (ADR 0010).

func (s *Server) handleListUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListUsers(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	out := make([]userResponse, 0, len(rows))
	for _, u := range rows {
		out = append(out, userResponse{u.ID, u.Username, u.IsAdmin, u.IsMaster, u.Email.String, u.Google, u.HasPassword})
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleDeleteUser(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	// As sessões do usuário somem junto (ON DELETE CASCADE na tabela sessions).
	n, err := s.queries.DeleteUser(r.Context(), id)
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "usuário não encontrado (o admin não pode ser apagado)")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// PUT /api/users/{id}/password {"password": "..."} — para quem esqueceu.
func (s *Server) handleResetPassword(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return
	}
	var body struct {
		Password string `json:"password"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	if !s.setPassword(w, r, id, body.Password) {
		return
	}
	// Senha resetada: derruba as sessões antigas dessa pessoa.
	if err := s.queries.DeleteUserSessions(r.Context(), id); err != nil {
		internalError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

var errUserNotFound = errors.New("usuário não encontrado")

// PUT /api/master {"userId": "..."} → passa o papel de mestre.
// {"userId": null} → ninguém mestra (entre campanhas).
func (s *Server) handleSetMaster(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UserID *string `json:"userId"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	var target pgtype.UUID
	if body.UserID != nil {
		var ok bool
		if target, ok = parseUUID(*body.UserID); !ok {
			writeError(w, http.StatusBadRequest, "id inválido")
			return
		}
	}

	// Transação: tirar o mestre atual e dar ao novo acontecem juntos.
	// Se o novo não existir, o rollback devolve o papel ao antigo —
	// a mesa nunca fica num estado pela metade.
	err := s.inTx(r.Context(), func(q *sqlc.Queries) error {
		if err := q.ClearMaster(r.Context()); err != nil {
			return err
		}
		if !target.Valid {
			return nil
		}
		n, err := q.SetMaster(r.Context(), target)
		if err != nil {
			return err
		}
		if n == 0 {
			return errUserNotFound
		}
		return nil
	})
	if errors.Is(err, errUserNotFound) {
		writeError(w, http.StatusNotFound, err.Error())
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
