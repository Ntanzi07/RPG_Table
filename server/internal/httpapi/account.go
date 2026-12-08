package httpapi

import (
	"net/http"

	"rpgtable/internal/auth"
	"rpgtable/internal/db/sqlc"
)

// Nome e foto da própria conta (ADR 0042). E-mail em recovery.go, senha em auth.go.

// PUT /api/me/name {"username": "..."} — é também o nome de entrar no site.
func (s *Server) handleChangeName(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username string `json:"username"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	name, err := auth.NormalizeUsername(body.Username)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	me := currentUser(r)
	err = s.queries.UpdateUsername(r.Context(), sqlc.UpdateUsernameParams{ID: me.ID, Username: name})
	if isUniqueViolation(err) {
		writeError(w, http.StatusConflict, "esse nome já está em uso")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.writeUser(w, r, http.StatusOK, me.ID)
}

// POST /api/me/photo (multipart, campo "photo")
func (s *Server) handleMyPhoto(w http.ResponseWriter, r *http.Request) {
	if name, ok := s.savePhoto(w, r); ok {
		s.replaceMyPhoto(w, r, name)
	}
}

// DELETE /api/me/photo
func (s *Server) handleDeleteMyPhoto(w http.ResponseWriter, r *http.Request) {
	s.replaceMyPhoto(w, r, "")
}

func (s *Server) replaceMyPhoto(w http.ResponseWriter, r *http.Request, name string) {
	me := currentUser(r)
	old, err := s.queries.SetUserPhoto(r.Context(), sqlc.SetUserPhotoParams{ID: me.ID, Photo: name})
	if err != nil {
		s.uploads.Remove(name)
		internalError(w, err)
		return
	}
	s.uploads.Remove(old)
	s.writeUser(w, r, http.StatusOK, me.ID)
}
