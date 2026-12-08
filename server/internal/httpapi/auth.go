package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/auth"
	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/uploads"
)

const sessionTTL = 30 * 24 * time.Hour // um mês logado: a mesa é entre conhecidos

type credentials struct {
	Username string `json:"username"` // no login e no "esqueci a senha": nome ou e-mail
	Password string `json:"password"`
	Email    string `json:"email"` // só no cadastro; opcional
}

// userResponse é o que sai pela API. Um tipo próprio (DTO) em vez da struct
// do banco: assim um campo novo no banco (ex.: password_hash) nunca vaza por acidente.
type userResponse struct {
	ID       pgtype.UUID `json:"id"`
	Username string      `json:"username"`
	IsAdmin  bool        `json:"isAdmin"`
	Email    string      `json:"email"` // vazio = sem e-mail; só a própria pessoa e o admin recebem
	Google   bool        `json:"google"`
	// false = conta criada pelo Google, ainda sem senha
	HasPassword bool            `json:"hasPassword"`
	Photo       string          `json:"photo"` // vazio = sem foto
	PhotoCrop   json.RawMessage `json:"photoCrop"`
}

func (s *Server) userView(ctx context.Context, id pgtype.UUID) (userResponse, error) {
	u, err := s.queries.GetUser(ctx, id)
	return userResponse{u.ID, u.Username, u.IsAdmin, u.Email.String, u.Google, u.HasPassword, uploads.URL(u.Photo), u.PhotoCrop}, err
}

func (s *Server) writeUser(w http.ResponseWriter, r *http.Request, status int, id pgtype.UUID) {
	u, err := s.userView(r.Context(), id)
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, status, u)
}

// confirmPassword pede a senha atual antes de mexer no acesso da conta. Quem ainda não
// tem senha (conta do Google) passa direto. Em caso de erro já responde.
func (s *Server) confirmPassword(w http.ResponseWriter, r *http.Request, id pgtype.UUID, pw string) bool {
	hash, err := s.queries.GetUserPasswordHash(r.Context(), id)
	if err != nil {
		internalError(w, err)
		return false
	}
	if hash != "" && !auth.CheckPassword(hash, pw) {
		writeError(w, http.StatusBadRequest, "senha atual incorreta")
		return false
	}
	return true
}

// POST /api/setup — cria a primeira conta: o admin, que fica com as campanhas sem mestre. Só funciona com o banco vazio.
func (s *Server) handleSetup(w http.ResponseWriter, r *http.Request) {
	n, err := s.queries.CountUsers(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	if n > 0 {
		writeError(w, http.StatusConflict, "o sistema já foi configurado")
		return
	}
	s.createAccount(w, r, true)
}

// POST /api/register — cadastro aberto de jogador (ADR 0010).
func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	n, err := s.queries.CountUsers(r.Context())
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusConflict, "o admin ainda não foi criado")
		return
	}
	s.createAccount(w, r, false)
}

func (s *Server) createAccount(w http.ResponseWriter, r *http.Request, first bool) {
	var c credentials
	if !readJSON(w, r, &c) {
		return
	}
	name, err := auth.NormalizeUsername(c.Username)
	if err == nil {
		err = auth.ValidatePassword(c.Password)
	}
	var email pgtype.Text
	if err == nil {
		email, err = parseEmail(c.Email)
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	hash, err := auth.HashPassword(c.Password)
	if err != nil {
		internalError(w, err)
		return
	}
	id, err := s.queries.CreateUser(r.Context(), sqlc.CreateUserParams{
		Username: name, PasswordHash: hash, IsAdmin: first, Email: email,
	})
	if isUniqueViolation(err) {
		// Pode ser nome repetido — ou dois setups ao mesmo tempo, que o
		// índice de admin único barra. O banco é a última linha de defesa.
		writeError(w, http.StatusConflict, "esse nome ou e-mail já está em uso")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	if first {
		if err := s.queries.AdoptCampaigns(r.Context(), id); err != nil {
			internalError(w, err)
			return
		}
	}
	if err := s.startSession(r.Context(), w, id); err != nil {
		internalError(w, err)
		return
	}
	s.writeUser(w, r, http.StatusCreated, id)
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if !readJSON(w, r, &c) {
		return
	}
	u, ok := s.checkLogin(w, r, c)
	if !ok {
		return
	}
	_ = s.queries.DeleteExpiredSessions(r.Context()) // faxina oportunista
	if err := s.startSession(r.Context(), w, u.ID); err != nil {
		internalError(w, err)
		return
	}
	s.writeUser(w, r, http.StatusOK, u.ID)
}

// checkLogin confere nome/e-mail e senha. Em caso de erro já responde.
func (s *Server) checkLogin(w http.ResponseWriter, r *http.Request, c credentials) (sqlc.GetUserByLoginRow, bool) {
	u, err := s.queries.GetUserByLogin(r.Context(), strings.TrimSpace(c.Username))
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && u.PasswordHash == "") { // não existe, ou só entra pelo Google
		auth.CheckPasswordDummy(c.Password) // mesmo tempo de resposta
		writeError(w, http.StatusUnauthorized, "usuário ou senha incorretos")
		return u, false
	}
	if err != nil {
		internalError(w, err)
		return u, false
	}
	if !auth.CheckPassword(u.PasswordHash, c.Password) {
		// Mesma mensagem do "não existe": não revela quais nomes existem.
		writeError(w, http.StatusUnauthorized, "usuário ou senha incorretos")
		return u, false
	}
	return u, true
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		_ = s.queries.DeleteSession(r.Context(), auth.HashToken(c.Value))
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/", MaxAge: -1, HttpOnly: true})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	s.writeUser(w, r, http.StatusOK, currentUser(r).ID)
}

// PUT /api/me/password {"current": "...", "new": "..."}
func (s *Server) handleChangePassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Current string `json:"current"`
		New     string `json:"new"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	me := currentUser(r)
	if s.confirmPassword(w, r, me.ID, body.Current) && s.setPassword(w, r, me.ID, body.New) {
		w.WriteHeader(http.StatusNoContent)
	}
}

// setPassword valida e grava a nova senha. Em caso de erro já responde
// ao cliente e devolve false; em caso de sucesso, quem chamou responde.
func (s *Server) setPassword(w http.ResponseWriter, r *http.Request, id pgtype.UUID, pw string) bool {
	if err := auth.ValidatePassword(pw); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return false
	}
	hash, err := auth.HashPassword(pw)
	if err != nil {
		internalError(w, err)
		return false
	}
	n, err := s.queries.UpdateUserPassword(r.Context(), sqlc.UpdateUserPasswordParams{ID: id, PasswordHash: hash})
	if err != nil {
		internalError(w, err)
		return false
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "usuário não encontrado")
		return false
	}
	return true
}

// startSession cria o token, grava o HASH no banco e manda o token no cookie.
func (s *Server) startSession(ctx context.Context, w http.ResponseWriter, userID pgtype.UUID) error {
	token, hash, err := auth.NewToken()
	if err != nil {
		return err
	}
	expires := time.Now().Add(sessionTTL)
	err = s.queries.CreateSession(ctx, sqlc.CreateSessionParams{
		TokenHash: hash,
		UserID:    userID,
		ExpiresAt: pgtype.Timestamptz{Time: expires, Valid: true},
	})
	if err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    token,
		Path:     "/",
		Expires:  expires,
		HttpOnly: true,                 // JavaScript não lê → protege de XSS
		SameSite: http.SameSiteLaxMode, // outro site não dispara ações com seu cookie
		// Secure: false — rede local sem HTTPS. Se um dia tiver HTTPS, ligar.
	})
	return nil
}
