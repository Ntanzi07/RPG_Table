package httpapi

import (
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"rpgtable/internal/uploads"
)

// Rotas do ADMIN: gerenciar contas (ADR 0010).

func (s *Server) handleListUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListUsers(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	out := make([]userResponse, 0, len(rows))
	for _, u := range rows {
		out = append(out, userResponse{u.ID, u.Username, u.IsAdmin, u.Email.String, u.Google, u.HasPassword, uploads.URL(u.Photo), u.PhotoCrop})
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
	photo, err := s.queries.DeleteUser(r.Context(), id)
	if isForeignKeyViolation(err) {
		writeError(w, http.StatusConflict, "essa pessoa mestra uma campanha; passe a campanha para outra antes de apagar a conta")
		return
	}
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "usuário não encontrado (o admin não pode ser apagado)")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.uploads.Remove(photo)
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
