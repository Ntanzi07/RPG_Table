package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strconv"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/uploads"
)

// Fundo da tela de entrada (ADR 0037). Quem lê é GET /api/health, porque a tela
// aparece antes do login; trocar é só do admin.
type loginImage struct {
	URL   string     `json:"url"` // vazio = fundo liso
	Focus imageFocus `json:"focus"`
}

func (s *Server) loginImage(ctx context.Context) (loginImage, error) {
	i, err := s.queries.GetLoginImage(ctx)
	return loginImage{uploads.URL(i.LoginImage), imageFocus{i.LoginImageX, i.LoginImageY, i.LoginImageZoom}}, err
}

// PUT /api/login-image (multipart): x, y, zoom e, se for trocar o arquivo, image.
func (s *Server) handleSetLoginImage(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 6<<20) // 5 MB de imagem + folga do multipart
	file, _, err := r.FormFile("image")
	var tooBig *http.MaxBytesError
	switch {
	case errors.As(err, &tooBig):
		writeError(w, http.StatusRequestEntityTooLarge, "a imagem passa de 5 MB")
		return
	case err != nil && !errors.Is(err, http.ErrMissingFile):
		writeError(w, http.StatusBadRequest, "formulário inválido")
		return
	}
	if file != nil {
		defer file.Close()
	}
	var f imageFocus
	for field, dst := range map[string]*int32{"x": &f.X, "y": &f.Y, "zoom": &f.Zoom} {
		n, err := strconv.ParseInt(r.FormValue(field), 10, 32)
		if err != nil {
			writeError(w, http.StatusBadRequest, "enquadramento inválido")
			return
		}
		*dst = int32(n)
	}
	if !f.valid() {
		writeError(w, http.StatusBadRequest, "enquadramento inválido")
		return
	}

	if file == nil { // só o enquadramento
		if err := s.queries.SetLoginImageFocus(r.Context(), sqlc.SetLoginImageFocusParams{
			LoginImageX: f.X, LoginImageY: f.Y, LoginImageZoom: f.Zoom,
		}); err != nil {
			internalError(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	name, err := s.uploads.Save(file)
	switch {
	case errors.Is(err, uploads.ErrNotImage):
		writeError(w, http.StatusBadRequest, err.Error())
		return
	case errors.Is(err, uploads.ErrTooLarge):
		writeError(w, http.StatusRequestEntityTooLarge, "a imagem passa de 5 MB")
		return
	case err != nil:
		internalError(w, err)
		return
	}
	s.replaceLoginImage(w, r, name, f)
}

// DELETE /api/login-image — volta ao fundo liso.
func (s *Server) handleDeleteLoginImage(w http.ResponseWriter, r *http.Request) {
	s.replaceLoginImage(w, r, "", imageFocus{50, 50, 100})
}

func (s *Server) replaceLoginImage(w http.ResponseWriter, r *http.Request, name string, f imageFocus) {
	old, err := s.queries.SetLoginImage(r.Context(), sqlc.SetLoginImageParams{
		LoginImage: name, LoginImageX: f.X, LoginImageY: f.Y, LoginImageZoom: f.Zoom,
	})
	if err != nil {
		s.uploads.Remove(name)
		internalError(w, err)
		return
	}
	s.uploads.Remove(old)
	w.WriteHeader(http.StatusNoContent)
}
