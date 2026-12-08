// Package httpapi monta as rotas HTTP. Os handlers recebem as dependências
// pela struct Server (injeção de dependência simples, sem variáveis globais),
// o que facilita testar e deixa claro do que cada parte precisa.
package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/google"
	"rpgtable/internal/realtime"
	"rpgtable/internal/rules"
	"rpgtable/internal/uploads"
)

type Server struct {
	PublicURL string // endereço para os usuários (QR code da mesa)
	// SendMail envia um e-mail de texto; nil = e-mail não configurado (ADR 0034)
	SendMail    func(to, subject, body string) error
	Google      google.Client // login com Google por código (google.go, ADR 0035)
	googleFlows googleFlows
	pool        *pgxpool.Pool
	queries     *sqlc.Queries
	catalog     *rules.Catalog
	uploads     *uploads.Store // fotos (5 MB)
	mapUploads  *uploads.Store // mapas (25 MB), mesma pasta

	// mesa em tempo real (ws.go, ADR 0019)
	hub       *realtime.Hub
	live      liveTable
	saveViews *realtime.Debouncer
}

func New(pool *pgxpool.Pool, catalog *rules.Catalog, up *uploads.Store) *Server {
	s := &Server{
		pool: pool, queries: sqlc.New(pool), catalog: catalog,
		uploads: up, mapUploads: up.WithLimit(25 << 20),
		hub:       realtime.NewHub(),
		live:      liveTable{views: map[string]json.RawMessage{}, tables: map[string]tableNow{}, frozen: map[string]bool{}},
		saveViews: realtime.NewDebouncer(viewSaveDelay),
	}
	s.hub.OnPresence = s.publishPresence
	return s
}

func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", s.handleHealth)

	// autenticação (auth.go)
	mux.HandleFunc("POST /api/setup", s.handleSetup)
	mux.HandleFunc("POST /api/register", s.handleRegister)
	mux.HandleFunc("POST /api/login", s.handleLogin)
	mux.HandleFunc("POST /api/logout", s.handleLogout)
	mux.HandleFunc("GET /api/me", s.requireUser(s.handleMe))
	mux.HandleFunc("PUT /api/me/name", s.requireUser(s.handleChangeName)) // account.go
	mux.HandleFunc("POST /api/me/photo", s.requireUser(s.handleMyPhoto))
	mux.HandleFunc("DELETE /api/me/photo", s.requireUser(s.handleDeleteMyPhoto))
	mux.HandleFunc("DELETE /api/me/sessions", s.requireUser(s.handleLogoutOthers))
	mux.HandleFunc("PUT /api/me/password", s.requireUser(s.handleChangePassword))
	mux.HandleFunc("PUT /api/me/email", s.requireUser(s.handleChangeEmail)) // recovery.go
	mux.HandleFunc("POST /api/password/forgot", s.handleForgotPassword)
	mux.HandleFunc("POST /api/password/reset", s.handleResetByCode)
	mux.HandleFunc("POST /api/google/start", s.handleGoogleStart) // google.go
	mux.HandleFunc("POST /api/google/poll", s.handleGooglePoll)
	mux.HandleFunc("POST /api/google/finish", s.handleGoogleFinish)
	mux.HandleFunc("POST /api/me/google", s.requireUser(s.handleGoogleLink))
	mux.HandleFunc("DELETE /api/me/google", s.requireUser(s.handleGoogleUnlink))
	mux.HandleFunc("POST /api/mail/test", s.requireAdmin(s.handleTestMail))
	mux.HandleFunc("PUT /api/login-image", s.requireAdmin(s.handleSetLoginImage)) // loginimage.go
	mux.HandleFunc("DELETE /api/login-image", s.requireAdmin(s.handleDeleteLoginImage))

	// administração de contas (users.go) — só o admin
	mux.HandleFunc("GET /api/users", s.requireAdmin(s.handleListUsers))
	mux.HandleFunc("DELETE /api/users/{id}", s.requireAdmin(s.handleDeleteUser))
	mux.HandleFunc("PUT /api/users/{id}/password", s.requireAdmin(s.handleResetPassword))
	mux.HandleFunc("GET /api/admin/campaigns", s.requireAdmin(s.handleListAllCampaigns)) // campaigns.go
	mux.HandleFunc("PUT /api/admin/campaigns/{id}/master", s.requireAdmin(s.handleSetCampaignMaster))

	// compêndio (compendium.go) — todos os logados podem consultar
	mux.HandleFunc("GET /api/compendium", s.requireUser(s.handleCompendiumSearch))
	mux.HandleFunc("GET /api/compendium/kinds", s.requireUser(s.handleCompendiumKinds))
	mux.HandleFunc("GET /api/compendium/credits", s.handleCompendiumCredits)
	mux.HandleFunc("GET /api/compendium/sources", s.requireUser(s.handleCompendiumSources))
	mux.HandleFunc("GET /api/compendium/facets", s.requireUser(s.handleCompendiumFacets))
	mux.HandleFunc("GET /api/compendium/{kind}/{slug}", s.requireUser(s.handleCompendiumGet))

	// conteúdo da mesa (mesa.go) — só quem está mestrando
	mux.HandleFunc("POST /api/compendium/mesa", s.requireMaster(s.handleCreateMesa))
	mux.HandleFunc("PUT /api/compendium/mesa/{id}", s.requireMaster(s.handleUpdateMesa))
	mux.HandleFunc("DELETE /api/compendium/mesa/{id}", s.requireMaster(s.handleDeleteMesa))

	// fichas (characters.go)
	mux.HandleFunc("GET /api/characters", s.requireUser(s.handleListCharacters))
	mux.HandleFunc("POST /api/characters", s.requireUser(s.handleCreateCharacter))
	mux.HandleFunc("POST /api/characters/preview", s.requireUser(s.handlePreviewCharacter))
	mux.HandleFunc("GET /api/characters/{id}", s.requireUser(s.handleGetCharacter))
	mux.HandleFunc("PUT /api/characters/{id}", s.requireUser(s.handleUpdateCharacter))
	mux.HandleFunc("PATCH /api/characters/{id}", s.requireUser(s.handlePatchCharacter)) // edição na ficha (notebook.go)
	mux.HandleFunc("DELETE /api/characters/{id}", s.requireUser(s.handleDeleteCharacter))
	mux.HandleFunc("POST /api/characters/{id}/photo", s.requireUser(s.handleCharacterPhoto))
	mux.HandleFunc("PATCH /api/characters/{id}/session", s.requireUser(s.handleCharacterSession))
	mux.HandleFunc("POST /api/characters/{id}/level-up", s.requireUser(s.handleLevelUp))
	mux.HandleFunc("GET /api/builder/options", s.requireUser(s.handleBuilderOptions))
	mux.HandleFunc("GET /api/builder/progression", s.requireUser(s.handleBuilderProgression))

	// mapas e mesa (maps.go)
	mux.HandleFunc("GET /api/maps", s.requireMaster(s.handleListMaps))
	mux.HandleFunc("POST /api/maps", s.requireMaster(s.handleCreateMap))
	mux.HandleFunc("GET /api/maps/{id}", s.requireMaster(s.handleGetMap))
	mux.HandleFunc("PUT /api/maps/{id}", s.requireMaster(s.handleUpdateMap))
	mux.HandleFunc("PUT /api/maps/{id}/view", s.requireMaster(s.handleUpdateMapView))
	mux.HandleFunc("DELETE /api/maps/{id}", s.requireMaster(s.handleDeleteMap))
	mux.HandleFunc("PUT /api/table/active", s.requireMaster(s.handleSetActiveMap))
	mux.HandleFunc("GET /api/table/scenes", s.requireMaster(s.handleListScenes))
	mux.HandleFunc("PUT /api/table/frozen", s.requireMaster(s.handleFreezeTable)) // session_aids.go
	mux.HandleFunc("GET /api/session/notes", s.requireMaster(s.handleGetSessionNotes))
	mux.HandleFunc("PUT /api/session/notes", s.requireMaster(s.handleSetSessionNotes))
	mux.HandleFunc("GET /api/session/places", s.requireMaster(s.handleSessionPlaces))
	mux.HandleFunc("GET /api/table", s.requireMember(s.handleGetTable))
	mux.HandleFunc("GET /api/ws", s.requireMember(s.handleWS)) // mesa em tempo real (ws.go)

	// tokens (tokens.go) — só quem mestra
	mux.HandleFunc("POST /api/maps/{id}/tokens", s.requireMaster(s.handleCreateToken))
	mux.HandleFunc("PATCH /api/tokens/{id}", s.requireMaster(s.handleUpdateToken))
	mux.HandleFunc("DELETE /api/tokens/{id}", s.requireMaster(s.handleDeleteToken))
	mux.HandleFunc("POST /api/maps/{id}/fog", s.requireMaster(s.handleFog))       // névoa (fog.go)
	mux.HandleFunc("POST /api/maps/{id}/combat", s.requireMaster(s.handleCombat)) // iniciativa e turnos (combat.go)

	// campanhas (campaigns.go, ADR 0028 e 0039): quem cria é o mestre
	mux.HandleFunc("GET /api/game", s.requireMaster(s.handleGame)) // tela de jogo (game.go)
	mux.HandleFunc("GET /api/campaigns", s.requireUser(s.handleListCampaigns))
	mux.HandleFunc("POST /api/campaigns", s.requireUser(s.handleCreateCampaign))
	mux.HandleFunc("PUT /api/campaigns/{id}", s.masterOf(s.handleUpdateCampaign))
	mux.HandleFunc("PUT /api/campaigns/{id}/packages", s.masterOf(s.handleSetPackages))
	mux.HandleFunc("DELETE /api/campaigns/{id}", s.masterOf(s.handleDeleteCampaign))
	mux.HandleFunc("GET /api/campaigns/{id}/members", s.memberOf(s.handleListMembers))
	mux.HandleFunc("POST /api/campaigns/{id}/members", s.masterOf(s.handleAddMember))
	mux.HandleFunc("DELETE /api/campaigns/{id}/members/{user}", s.masterOf(s.handleRemoveMember))
	mux.HandleFunc("PUT /api/characters/{id}/campaign", s.requireUser(s.handleCharacterCampaign))

	// mundo da campanha (world.go) — ler: participantes (filtrado); escrever: mestre
	mux.HandleFunc("GET /api/world", s.requireMember(s.handleListWorld))
	mux.HandleFunc("GET /api/world/{slug}", s.requireMember(s.handleGetWorld))
	mux.HandleFunc("POST /api/world", s.requireMaster(s.handleCreateWorld))
	mux.HandleFunc("PUT /api/world/{slug}", s.requireMaster(s.handleUpdateWorld))
	mux.HandleFunc("PATCH /api/world/{slug}", s.requireMaster(s.handleRevealWorld))
	mux.HandleFunc("DELETE /api/world/{slug}", s.requireMaster(s.handleDeleteWorld))
	mux.HandleFunc("POST /api/world/{slug}/image", s.requireMaster(s.handleWorldImage))
	mux.HandleFunc("POST /api/world/{slug}/move", s.requireMaster(s.handleMoveWorld))

	// arquivos enviados (fotos e mapas)
	mux.HandleFunc("GET /uploads/{name}", s.uploads.Handler())

	return limitBody(mux)
}

// GET /api/health — além de "estou vivo", diz se o banco responde e se
// ainda falta criar o admin (o front usa isso para mostrar a tela de setup).
func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()

	n, err := s.queries.CountUsers(ctx)
	if err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]any{"status": "degraded", "db": "erro"})
		return
	}
	// Sem a imagem, a tela de entrada ainda funciona: o erro não derruba o health.
	bg, err := s.loginImage(ctx)
	if err != nil {
		bg = loginImage{Focus: imageFocus{50, 50, 100}}
	}
	ips, inContainer := lanIPs()
	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "ok",
		"db":            "ok",
		"setupNeeded":   n == 0,
		"publicUrl":     s.PublicURL,
		"mailEnabled":   s.SendMail != nil, // sem isso, "esqueci a senha" manda falar com o admin
		"googleEnabled": s.Google.Enabled(),
		"loginImage":    bg,
		"lanIps":        ips,         // para o QR code quando não há PUBLIC_URL
		"inContainer":   inContainer, // no Docker os IPs não servem: precisa do PUBLIC_URL
	})
}

// inTx roda fn numa transação: ou tudo é gravado, ou nada.
// Se fn devolver erro (ou der panic), faz rollback.
func (s *Server) inTx(ctx context.Context, fn func(q *sqlc.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) // não faz nada se o Commit já aconteceu
	if err := fn(s.queries.WithTx(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
