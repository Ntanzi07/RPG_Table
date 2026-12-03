package httpapi

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/auth"
	"rpgtable/internal/db/sqlc"
)

const sessionTTL = 30 * 24 * time.Hour // um mês logado: a mesa é entre conhecidos

type credentials struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// userResponse é o que sai pela API. Um tipo próprio (DTO) em vez da struct
// do banco: assim um campo novo no banco (ex.: password_hash) nunca vaza por acidente.
type userResponse struct {
	ID       pgtype.UUID `json:"id"`
	Username string      `json:"username"`
	IsAdmin  bool        `json:"isAdmin"`
	IsMaster bool        `json:"isMaster"`
}

// POST /api/setup — cria a primeira conta: admin E mestre. Só funciona com o banco vazio.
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
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	hash, err := auth.HashPassword(c.Password)
	if err != nil {
		internalError(w, err)
		return
	}
	u, err := s.queries.CreateUser(r.Context(), sqlc.CreateUserParams{
		Username: name, PasswordHash: hash, IsAdmin: first, IsMaster: first,
	})
	if isUniqueViolation(err) {
		// Pode ser nome repetido — ou dois setups ao mesmo tempo, que o
		// índice de admin único barra. O banco é a última linha de defesa.
		writeError(w, http.StatusConflict, "esse nome já está em uso")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	if err := s.startSession(r.Context(), w, u.ID); err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, userResponse{u.ID, u.Username, u.IsAdmin, u.IsMaster})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if !readJSON(w, r, &c) {
		return
	}
	u, err := s.queries.GetUserByUsername(r.Context(), c.Username)
	if errors.Is(err, pgx.ErrNoRows) {
		auth.CheckPasswordDummy(c.Password) // mesmo tempo de resposta
		writeError(w, http.StatusUnauthorized, "usuário ou senha incorretos")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	if !auth.CheckPassword(u.PasswordHash, c.Password) {
		// Mesma mensagem do "não existe": não revela quais nomes existem.
		writeError(w, http.StatusUnauthorized, "usuário ou senha incorretos")
		return
	}
	_ = s.queries.DeleteExpiredSessions(r.Context()) // faxina oportunista
	if err := s.startSession(r.Context(), w, u.ID); err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, userResponse{u.ID, u.Username, u.IsAdmin, u.IsMaster})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		_ = s.queries.DeleteSession(r.Context(), auth.HashToken(c.Value))
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/", MaxAge: -1, HttpOnly: true})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	writeJSON(w, http.StatusOK, userResponse{u.ID, u.Username, u.IsAdmin, u.IsMaster})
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
	hash, err := s.queries.GetUserPasswordHash(r.Context(), me.ID)
	if err != nil {
		internalError(w, err)
		return
	}
	if !auth.CheckPassword(hash, body.Current) {
		writeError(w, http.StatusBadRequest, "senha atual incorreta")
		return
	}
	if s.setPassword(w, r, me.ID, body.New) {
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
