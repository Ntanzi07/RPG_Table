package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"

	"rpgtable/internal/auth"
	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/uploads"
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

// DELETE /api/me/sessions — sai da conta em todos os outros aparelhos; este continua dentro.
func (s *Server) handleLogoutOthers(w http.ResponseWriter, r *http.Request) {
	c, err := r.Cookie(sessionCookie)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "faça login")
		return
	}
	n, err := s.queries.DeleteOtherSessions(r.Context(), sqlc.DeleteOtherSessionsParams{
		UserID: currentUser(r).ID, TokenHash: auth.HashToken(c.Value),
	})
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"closed": n})
}

// POST /api/me/photo (multipart: "photo" e "crop"; sem "photo", muda só o recorte)
func (s *Server) handleMyPhoto(w http.ResponseWriter, r *http.Request) {
	name, crop, ok := s.savePhoto(w, r)
	if !ok {
		return
	}
	if name != "" {
		s.replaceMyPhoto(w, r, name, crop)
		return
	}
	me := currentUser(r)
	if err := s.queries.SetUserPhotoCrop(r.Context(), sqlc.SetUserPhotoCropParams{ID: me.ID, PhotoCrop: crop}); err != nil {
		internalError(w, err)
		return
	}
	s.writeUser(w, r, http.StatusOK, me.ID)
}

// DELETE /api/me/photo
func (s *Server) handleDeleteMyPhoto(w http.ResponseWriter, r *http.Request) {
	s.replaceMyPhoto(w, r, "", json.RawMessage("{}"))
}

func (s *Server) replaceMyPhoto(w http.ResponseWriter, r *http.Request, name string, crop json.RawMessage) {
	me := currentUser(r)
	old, err := s.queries.SetUserPhoto(r.Context(), sqlc.SetUserPhotoParams{ID: me.ID, Photo: name, PhotoCrop: crop})
	if err != nil {
		s.uploads.Remove(name)
		internalError(w, err)
		return
	}
	s.uploads.Remove(old)
	s.writeUser(w, r, http.StatusOK, me.ID)
}

// ---------- retrato do herói e foto da conta ----------

// photoCrop: o recorte em cada formato (ADR 0046). X e Y = centro, em % da imagem; Zoom em %.
// Ausente = o enquadramento padrão do front.
type photoCrop struct {
	Tall   *cropArea `json:"tall,omitempty"`   // em pé, 4:5: fichas e painel do mestre
	Square *cropArea `json:"square,omitempty"` // quadrado: token do mapa e foto da conta
	Wide   *cropArea `json:"wide,omitempty"`   // deitado, 3:1: banner das páginas do Mundo
	Card   *cropArea `json:"card,omitempty"`   // 3:2: cartões do Mundo
}

type cropArea struct {
	X    float64 `json:"x"`
	Y    float64 `json:"y"`
	Zoom float64 `json:"zoom"`
}

func (a *cropArea) valid() bool {
	return a == nil || (a.X >= 0 && a.X <= 100 && a.Y >= 0 && a.Y <= 100 && a.Zoom >= 100 && a.Zoom <= 400)
}

// parseCrop confere o recorte e devolve só os campos conhecidos. Vazio = "{}".
func parseCrop(raw string) (json.RawMessage, bool) {
	var c photoCrop
	if raw != "" && json.Unmarshal([]byte(raw), &c) != nil || !c.Tall.valid() || !c.Square.valid() || !c.Wide.valid() || !c.Card.valid() {
		return nil, false
	}
	out, err := json.Marshal(c)
	return out, err == nil
}

// savePhoto lê o formulário: guarda a imagem do campo "photo" e confere o "crop". Nome vazio =
// veio só o recorte. Em caso de erro já responde.
func (s *Server) savePhoto(w http.ResponseWriter, r *http.Request) (name string, crop json.RawMessage, ok bool) {
	r.Body = http.MaxBytesReader(w, r.Body, 6<<20) // 5 MB de imagem + folga do multipart
	file, _, err := r.FormFile("photo")
	if err == nil {
		defer file.Close()
	}
	rawCrop := r.FormValue("crop")
	if err != nil && (!errors.Is(err, http.ErrMissingFile) || rawCrop == "") {
		writeError(w, http.StatusBadRequest, "envie a imagem no campo \"photo\" (máx. 5 MB)")
		return "", nil, false
	}
	crop, ok = parseCrop(rawCrop)
	if !ok {
		writeError(w, http.StatusBadRequest, "recorte inválido")
		return "", nil, false
	}
	if file == nil {
		return "", crop, true
	}
	name, err = s.uploads.Save(file)
	switch {
	case errors.Is(err, uploads.ErrNotImage):
		writeError(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, uploads.ErrTooLarge):
		writeError(w, http.StatusRequestEntityTooLarge, "a imagem passa de 5 MB")
	case err != nil:
		internalError(w, err)
	}
	return name, crop, err == nil
}
