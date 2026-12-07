package httpapi

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/auth"
	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/mail"
)

// E-mail da conta e "esqueci a senha" (ADR 0034). Vai um código, não um link:
// funciona por qualquer endereço (Wi-Fi, NetBird) e não há link para forjar.

// parseEmail: vazio = sem e-mail (NULL).
func parseEmail(s string) (pgtype.Text, error) {
	if strings.TrimSpace(s) == "" {
		return pgtype.Text{}, nil
	}
	a, err := mail.ParseAddress(s)
	return pgtype.Text{String: a, Valid: err == nil}, err
}

// PUT /api/me/email {"email": "...", "password": "..."} — pede a senha: quem controla
// o e-mail controla a conta.
func (s *Server) handleChangeEmail(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	email, err := parseEmail(body.Email)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	me := currentUser(r)
	if !s.confirmPassword(w, r, me.ID, body.Password) {
		return
	}
	err = s.inTx(r.Context(), func(q *sqlc.Queries) error {
		if err := q.UpdateUserEmail(r.Context(), sqlc.UpdateUserEmailParams{ID: me.ID, Email: email}); err != nil {
			return err
		}
		return q.DeletePasswordReset(r.Context(), me.ID) // código mandado ao e-mail antigo não vale mais
	})
	if isUniqueViolation(err) {
		writeError(w, http.StatusConflict, "esse e-mail já está em outra conta")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.writeUser(w, r, http.StatusOK, me.ID)
}

// POST /api/mail/test — o admin confere se o SMTP do .env funciona.
func (s *Server) handleTestMail(w http.ResponseWriter, r *http.Request) {
	me := currentUser(r)
	switch {
	case s.SendMail == nil:
		writeError(w, http.StatusBadRequest, "o envio de e-mail não está configurado (SMTP_HOST no .env)")
	case !me.Email.Valid:
		writeError(w, http.StatusBadRequest, "ponha um e-mail na sua conta primeiro")
	default:
		if err := s.SendMail(me.Email.String, "Teste da RPG Table", "Funcionou: o servidor consegue enviar e-mails.\n"); err != nil {
			writeError(w, http.StatusBadGateway, "o servidor de e-mail recusou: "+err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

// POST /api/password/forgot {"username": "nome ou e-mail"}
// Responde sempre igual, e na hora: não revela quem tem conta ou e-mail.
func (s *Server) handleForgotPassword(w http.ResponseWriter, r *http.Request) {
	var body credentials
	if !readJSON(w, r, &body) {
		return
	}
	if s.SendMail == nil {
		writeError(w, http.StatusServiceUnavailable, "o envio de e-mail não está ligado; peça uma senha nova ao admin")
		return
	}
	u, err := s.queries.GetUserByLogin(r.Context(), strings.TrimSpace(body.Username))
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		internalError(w, err)
		return
	}
	if err == nil && u.Email.Valid {
		go func() {
			if err := s.sendResetCode(u); err != nil {
				log.Printf("esqueci a senha: %v", err)
			}
		}()
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) sendResetCode(u sqlc.GetUserByLoginRow) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	code, err := auth.NewCode()
	if err != nil {
		return err
	}
	hash, err := auth.HashPassword(code)
	if err != nil {
		return err
	}
	n, err := s.queries.SavePasswordReset(ctx, sqlc.SavePasswordResetParams{UserID: u.ID, CodeHash: hash})
	if err != nil || n == 0 {
		return err
	}
	err = s.SendMail(u.Email.String, "Código para trocar a senha", fmt.Sprintf(
		"Oi, %s!\n\nSeu código para criar uma senha nova na RPG Table: %s %s\n\n"+
			"Ele vale por 15 minutos. Se não foi você que pediu, ignore este e-mail: sua senha continua a mesma.\n",
		u.Username, code[:4], code[4:]))
	if err != nil {
		_ = s.queries.DeletePasswordReset(ctx, u.ID) // não saiu: deixa pedir de novo sem esperar
	}
	return err
}

// POST /api/password/reset {"username", "code", "password"} → troca a senha e entra.
func (s *Server) handleResetByCode(w http.ResponseWriter, r *http.Request) {
	var body struct {
		credentials
		Code string `json:"code"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	// antes de conferir o código: senha curta não gasta tentativa
	if err := auth.ValidatePassword(body.Password); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	code := strings.Map(func(c rune) rune {
		if c < '0' || c > '9' {
			return -1
		}
		return c
	}, body.Code)
	const wrong = "código errado ou vencido; confira ou peça outro"

	u, err := s.queries.GetUserByLogin(r.Context(), strings.TrimSpace(body.Username))
	var codeHash string
	if err == nil {
		codeHash, err = s.queries.TryPasswordReset(r.Context(), u.ID)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		auth.CheckPasswordDummy(code) // mesmo tempo de resposta
		writeError(w, http.StatusBadRequest, wrong)
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	if !auth.CheckPassword(codeHash, code) {
		writeError(w, http.StatusBadRequest, wrong)
		return
	}
	hash, err := auth.HashPassword(body.Password)
	if err != nil {
		internalError(w, err)
		return
	}
	err = s.inTx(r.Context(), func(q *sqlc.Queries) error {
		n, err := q.UsePasswordReset(r.Context(), sqlc.UsePasswordResetParams{UserID: u.ID, CodeHash: codeHash})
		if err != nil {
			return err
		}
		if n == 0 {
			return pgx.ErrNoRows // outro pedido usou o código primeiro
		}
		if _, err := q.UpdateUserPassword(r.Context(), sqlc.UpdateUserPasswordParams{ID: u.ID, PasswordHash: hash}); err != nil {
			return err
		}
		return q.DeleteUserSessions(r.Context(), u.ID) // sai de todos os aparelhos
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, wrong)
		return
	}
	if err == nil {
		err = s.startSession(r.Context(), w, u.ID)
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.writeUser(w, r, http.StatusOK, u.ID)
}
