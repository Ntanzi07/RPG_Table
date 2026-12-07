package httpapi

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/auth"
	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/google"
)

// Login com Google por código (ADR 0035):
//   start  → o navegador recebe o código para digitar em google.com/device e um id secreto;
//   poll   → pergunta se a pessoa já confirmou; se a conta Google é conhecida, entra;
//   finish → conta Google nova: cria a conta ou liga a uma que já existe (com a senha dela).
// NÃO liga sozinho pelo e-mail: o e-mail das contas não é confirmado, e alguém poderia
// cadastrar o e-mail de outra pessoa antes para ficar com a conta.

const maxGoogleFlows = 200

type googleFlow struct {
	mu       sync.Mutex // um poll por vez
	device   string
	interval time.Duration
	nextPoll time.Time
	expires  time.Time        // só muda com googleFlows.mu
	link     pgtype.UUID      // válido = ligar a esta conta (Minha conta), não entrar
	who      *google.Identity // preenchido quando a pessoa confirma
}

// googleFlows fica em memória: dura minutos, e reiniciar a API só faz a pessoa pedir outro código.
type googleFlows struct {
	mu sync.Mutex
	m  map[string]*googleFlow
}

func (g *googleFlows) add(f *googleFlow) (string, bool) {
	id, _, err := auth.NewToken()
	if err != nil {
		return "", false
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	for k, old := range g.m {
		if time.Now().After(old.expires) {
			delete(g.m, k)
		}
	}
	if len(g.m) >= maxGoogleFlows {
		return "", false
	}
	if g.m == nil {
		g.m = map[string]*googleFlow{}
	}
	g.m[id] = f
	return id, true
}

func (g *googleFlows) get(id string) *googleFlow {
	g.mu.Lock()
	defer g.mu.Unlock()
	f := g.m[id]
	if f == nil || time.Now().After(f.expires) {
		return nil
	}
	return f
}

// done encurta a vida em vez de apagar: no celular a resposta pode se perder ao trocar
// de aplicativo, e o próximo poll entra do mesmo jeito.
func (g *googleFlows) done(f *googleFlow) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if t := time.Now().Add(2 * time.Minute); t.Before(f.expires) {
		f.expires = t
	}
}

func (g *googleFlows) remove(id string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	delete(g.m, id)
}

const googleExpired = "o código venceu; peça outro"

// POST /api/google/start
func (s *Server) handleGoogleStart(w http.ResponseWriter, r *http.Request) {
	s.startGoogle(w, r, pgtype.UUID{})
}

// POST /api/me/google {"password"} — ligar o Google à conta logada.
func (s *Server) handleGoogleLink(w http.ResponseWriter, r *http.Request) {
	var body credentials
	if readJSON(w, r, &body) && s.confirmPassword(w, r, currentUser(r).ID, body.Password) {
		s.startGoogle(w, r, currentUser(r).ID)
	}
}

func (s *Server) startGoogle(w http.ResponseWriter, r *http.Request, link pgtype.UUID) {
	if !s.Google.Enabled() {
		writeError(w, http.StatusServiceUnavailable, "o login com Google não está ligado")
		return
	}
	dc, err := s.Google.Start(r.Context())
	if err != nil {
		log.Printf("login com Google: %v", err)
		writeError(w, http.StatusBadGateway, "o Google não respondeu como esperado; tente de novo ou use a senha")
		return
	}
	interval := time.Duration(dc.Interval) * time.Second
	id, ok := s.googleFlows.add(&googleFlow{
		device: dc.Device, interval: interval, link: link,
		expires: time.Now().Add(time.Duration(dc.ExpiresIn) * time.Second),
	})
	if !ok {
		writeError(w, http.StatusServiceUnavailable, "muitos pedidos ao mesmo tempo; tente daqui a pouco")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "code": dc.UserCode, "url": dc.URL, "interval": dc.Interval})
}

type googleStatus struct {
	Status     string        `json:"status"` // "pending" | "ok" | "new"
	User       *userResponse `json:"user,omitempty"`
	Email      string        `json:"email,omitempty"`
	Name       string        `json:"name,omitempty"`
	EmailTaken bool          `json:"emailTaken,omitempty"` // já há conta com esse e-mail: provavelmente é da pessoa
}

// POST /api/google/poll {"id"}
func (s *Server) handleGooglePoll(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID string `json:"id"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	f := s.googleFlows.get(body.ID)
	if f == nil {
		writeError(w, http.StatusGone, googleExpired)
		return
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.who == nil {
		if time.Now().Before(f.nextPoll) {
			writeJSON(w, http.StatusOK, googleStatus{Status: "pending"})
			return
		}
		// Prazo próprio: se o celular trocar de aplicativo no meio, a resposta do Google
		// (que só vem uma vez) não se perde com a requisição.
		ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), 10*time.Second)
		who, err := s.Google.Poll(ctx, f.device)
		cancel()
		switch {
		case errors.Is(err, google.ErrPending), errors.Is(err, google.ErrSlowDown):
			if errors.Is(err, google.ErrSlowDown) {
				f.interval += 5 * time.Second
			}
			f.nextPoll = time.Now().Add(f.interval)
			writeJSON(w, http.StatusOK, googleStatus{Status: "pending"})
			return
		case err != nil:
			s.googleFlows.remove(body.ID)
			if errors.Is(err, google.ErrDenied) {
				writeError(w, http.StatusForbidden, "o acesso foi recusado no Google")
				return
			}
			log.Printf("login com Google: %v", err)
			writeError(w, http.StatusGone, "não deu para confirmar com o Google; peça outro código")
			return
		}
		f.who = &who
	}

	sub := pgtype.Text{String: f.who.Sub, Valid: true}
	owner, err := s.queries.GetUserIDByGoogle(r.Context(), sub)
	known := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		internalError(w, err)
		return
	}
	switch {
	case f.link.Valid:
		if known && owner != f.link {
			s.googleFlows.remove(body.ID)
			writeError(w, http.StatusConflict, "essa conta Google já está ligada a outro usuário")
			return
		}
		if !known && !s.linkGoogle(w, r, f.link, sub) {
			return
		}
		u, err := s.userView(r.Context(), f.link)
		if err != nil {
			internalError(w, err)
			return
		}
		s.googleFlows.done(f)
		writeJSON(w, http.StatusOK, googleStatus{Status: "ok", User: &u})
	case known:
		s.enterWithGoogle(w, r, f, owner)
	default:
		st := googleStatus{Status: "new", Email: f.who.Email, Name: f.who.Name}
		if st.Email != "" {
			u, err := s.queries.GetUserByLogin(r.Context(), st.Email)
			st.EmailTaken = err == nil && strings.EqualFold(u.Email.String, st.Email)
		}
		writeJSON(w, http.StatusOK, st)
	}
}

// POST /api/google/finish {"id", "username", "password"}
// Com senha: liga a uma conta que já existe. Sem senha: cria a conta com esse nome.
func (s *Server) handleGoogleFinish(w http.ResponseWriter, r *http.Request) {
	var body struct {
		credentials
		ID string `json:"id"`
	}
	if !readJSON(w, r, &body) {
		return
	}
	f := s.googleFlows.get(body.ID)
	if f == nil {
		writeError(w, http.StatusGone, googleExpired)
		return
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.who == nil || f.link.Valid {
		writeError(w, http.StatusBadRequest, "confirme no Google primeiro")
		return
	}
	sub := pgtype.Text{String: f.who.Sub, Valid: true}

	if body.Password != "" {
		u, ok := s.checkLogin(w, r, body.credentials)
		if ok && s.linkGoogle(w, r, u.ID, sub) {
			s.enterWithGoogle(w, r, f, u.ID)
		}
		return
	}

	name, err := auth.NormalizeUsername(body.Username)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if n, err := s.queries.CountUsers(r.Context()); err != nil || n == 0 {
		writeError(w, http.StatusConflict, "o admin ainda não foi criado")
		return
	}
	u, err := s.queries.CreateUser(r.Context(), sqlc.CreateUserParams{
		Username: name, Email: pgtype.Text{String: f.who.Email, Valid: f.who.Email != ""}, GoogleSub: sub,
	})
	if isUniqueViolation(err) {
		writeError(w, http.StatusConflict, "esse nome ou e-mail já está em uso; se a conta é sua, escolha “Já tenho conta”")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.enterWithGoogle(w, r, f, u)
}

func (s *Server) enterWithGoogle(w http.ResponseWriter, r *http.Request, f *googleFlow, id pgtype.UUID) {
	u, err := s.userView(r.Context(), id)
	if err == nil {
		err = s.startSession(r.Context(), w, id)
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.googleFlows.done(f)
	writeJSON(w, http.StatusOK, googleStatus{Status: "ok", User: &u})
}

// linkGoogle só liga conta que ainda não tem Google (não troca o de ninguém).
func (s *Server) linkGoogle(w http.ResponseWriter, r *http.Request, id pgtype.UUID, sub pgtype.Text) bool {
	n, err := s.queries.LinkGoogle(r.Context(), sqlc.LinkGoogleParams{ID: id, GoogleSub: sub})
	if isUniqueViolation(err) || (err == nil && n == 0) {
		writeError(w, http.StatusConflict, "essa conta já está ligada a outro Google")
		return false
	}
	if err != nil {
		internalError(w, err)
		return false
	}
	return true
}

// DELETE /api/me/google — sem senha não desliga: a pessoa ficaria sem como entrar.
func (s *Server) handleGoogleUnlink(w http.ResponseWriter, r *http.Request) {
	id := currentUser(r).ID
	n, err := s.queries.UnlinkGoogle(r.Context(), id)
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusBadRequest, "crie uma senha antes de desligar o Google")
		return
	}
	s.writeUser(w, r, http.StatusOK, id)
}
