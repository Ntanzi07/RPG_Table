package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/jackc/pgx/v5/pgxpool"

	"rpgtable/internal/auth"
	"rpgtable/internal/db"
	"rpgtable/internal/rules"
	"rpgtable/internal/uploads"
)

// Duas campanhas ao mesmo tempo não se enxergam (ADR 0039). Precisa de um Postgres
// VAZIO e descartável em TEST_EMPTY_DATABASE_URL (o teste grava; nunca o banco real).
func TestCampaignsAreSeparate(t *testing.T) {
	url := os.Getenv("TEST_EMPTY_DATABASE_URL")
	if url == "" {
		t.Skip("sem TEST_EMPTY_DATABASE_URL")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	up, err := uploads.New(t.TempDir(), 5<<20)
	if err != nil {
		t.Fatal(err)
	}
	for _, u := range []string{"gm1", "gm2", "ana", "bia"} {
		if _, err := pool.Exec(ctx, `WITH u AS (INSERT INTO users (username, password_hash, is_admin) VALUES ($1, 'x', $1 = 'gm1') RETURNING id)
			INSERT INTO sessions (token_hash, user_id, expires_at) SELECT $2, id, now() + interval '1 day' FROM u`, u, auth.HashToken("t-"+u)); err != nil {
			t.Fatal(err)
		}
	}
	s := New(pool, rules.NewCatalog(), up)
	srv := httptest.NewServer(s.Routes())
	defer srv.Close()
	defer s.Shutdown()

	// call faz a requisição como alguém, dentro de uma campanha, e confere o status.
	call := func(want int, who, campaign, method, path string, body, out any) {
		t.Helper()
		var b bytes.Buffer
		if body != nil {
			_ = json.NewEncoder(&b).Encode(body)
		}
		req, _ := http.NewRequest(method, srv.URL+path, &b)
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: "t-" + who})
		req.Header.Set("X-Campaign", campaign)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		var raw bytes.Buffer
		_, _ = raw.ReadFrom(res.Body)
		if res.StatusCode != want {
			t.Fatalf("%s %s como %s: %d, quero %d: %s", method, path, who, res.StatusCode, want, raw.String())
		}
		if out != nil {
			if err := json.Unmarshal(raw.Bytes(), out); err != nil {
				t.Fatal(err)
			}
		}
	}
	type m = map[string]any
	newID := func(who, campaign, path string, body m) string {
		t.Helper()
		var out struct{ ID string }
		call(201, who, campaign, "POST", path, body, &out)
		return out.ID
	}
	newMap := func(campaign string) (id string) {
		t.Helper()
		if err := pool.QueryRow(ctx, `INSERT INTO maps (name, image, width, height, campaign_id) VALUES ('Mapa', 'x.png', 700, 700, $1) RETURNING id::text`, campaign).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}

	// Cada um cria a sua e é o mestre dela; jogador entra só onde foi adicionado.
	c1 := newID("gm1", "", "/api/campaigns", m{"name": "Um"})
	c2 := newID("gm2", "", "/api/campaigns", m{"name": "Dois"})
	call(404, "ana", c1, "POST", "/api/campaigns/"+c1+"/members", m{"username": "ana"}, nil)
	call(204, "gm1", c1, "POST", "/api/campaigns/"+c1+"/members", m{"username": "Ana"}, nil)
	call(404, "gm1", c1, "POST", "/api/campaigns/"+c1+"/members", m{"username": "ninguem"}, nil)
	call(204, "gm2", c2, "POST", "/api/campaigns/"+c2+"/members", m{"username": "bia"}, nil)
	call(403, "ana", c1, "POST", "/api/campaigns/"+c1+"/members", m{"username": "bia"}, nil)
	var mine []struct {
		ID     string
		Master bool
	}
	call(200, "ana", "", "GET", "/api/campaigns", nil, &mine)
	if len(mine) != 1 || mine[0].ID != c1 || mine[0].Master {
		t.Fatalf("campanhas da ana: %+v", mine)
	}

	// Mundo e mesa: 404 para quem está fora, 403 para o jogador que tenta mestrar.
	call(404, "ana", c2, "GET", "/api/world", nil, nil)
	call(404, "ana", c1, "GET", "/api/world?campaign="+c2, nil, nil)
	call(404, "ana", c2, "GET", "/api/table", nil, nil)
	call(404, "ana", "", "GET", "/api/table", nil, nil)
	call(403, "ana", c1, "GET", "/api/game", nil, nil)
	call(201, "gm2", c2, "POST", "/api/world", m{"kind": "place", "title": "Torre", "revealed": true}, nil)
	call(404, "gm1", c1, "GET", "/api/world/torre", nil, nil)

	// Mapas: o mestre de uma não toca nos da outra, nem pelo id.
	map1, map2 := newMap(c1), newMap(c2)
	for _, r := range [][2]string{{"GET", ""}, {"DELETE", ""}, {"PUT", "/view"}, {"POST", "/fog"}, {"POST", "/combat"}, {"POST", "/tokens"}} {
		call(404, "gm1", c1, r[0], "/api/maps/"+map2+r[1], m{}, nil)
	}
	call(404, "gm1", c1, "PUT", "/api/table/active", m{"mapId": map2}, nil)

	// Fichas: só o dono e quem está na campanha dela.
	hero := newID("ana", c1, "/api/characters", m{"name": "Lia"})
	call(200, "gm1", c1, "GET", "/api/characters/"+hero, nil, nil)
	call(404, "gm2", c2, "GET", "/api/characters/"+hero, nil, nil)
	call(404, "bia", c2, "GET", "/api/characters/"+hero, nil, nil)
	call(403, "ana", c1, "POST", "/api/characters/"+hero+"/level-up", nil, nil)
	call(404, "ana", c1, "PUT", "/api/characters/"+hero+"/campaign", m{"campaignId": c2}, nil)
	call(400, "gm2", c2, "POST", "/api/maps/"+map2+"/tokens", m{"kind": "character", "characterId": hero}, nil)
	var tokens []struct{ ID string }
	call(200, "gm1", c1, "POST", "/api/maps/"+map1+"/tokens", m{"kind": "character", "characterId": hero}, &tokens)
	call(404, "gm2", c2, "PATCH", "/api/tokens/"+tokens[0].ID, m{"col": 2}, nil)
	call(404, "gm2", c2, "DELETE", "/api/tokens/"+tokens[0].ID, nil, nil)

	// Pacotes e conteúdo da mesa (ADR 0040): cada campanha com os seus.
	if _, err := pool.Exec(ctx, `INSERT INTO compendium_sources (source, version, entries, title) VALUES ('srd-5.1', '1', 1, 'SRD'), ('livro', '1', 1, 'Livro')`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO compendium_entries (kind, slug, name, source, data) VALUES
		('races', 'elf', 'Elf', 'srd-5.1', '{"name":"Elf","speed":30}'), ('races', 'gnoll', 'Gnoll', 'livro', '{"name":"Gnoll"}')`); err != nil {
		t.Fatal(err)
	}
	races := func(who, campaign string) (slugs string) {
		t.Helper()
		var out struct {
			Items []struct{ Slug, Source string }
		}
		call(200, who, campaign, "GET", "/api/compendium?kind=races", nil, &out)
		for _, e := range out.Items {
			slugs += e.Source + "/" + e.Slug + " "
		}
		return slugs
	}
	speed := func(who, campaign string) int {
		t.Helper()
		var out struct{ Speed int }
		call(200, who, campaign, "POST", "/api/characters/preview", m{"race": "elf"}, &out)
		return out.Speed
	}
	s.catalog.Put("races", "elf", json.RawMessage(`{"name":"Elf","speed":30}`))
	call(403, "ana", c1, "PUT", "/api/campaigns/"+c1+"/packages", m{"packages": []string{"livro"}}, nil)
	call(404, "gm2", c2, "PUT", "/api/campaigns/"+c1+"/packages", m{"packages": []string{"livro"}}, nil)
	call(204, "gm1", c1, "PUT", "/api/campaigns/"+c1+"/packages", m{"packages": []string{"livro", "nao-existe"}}, nil)
	call(204, "gm2", c2, "PUT", "/api/campaigns/"+c2+"/packages", m{"packages": []string{}}, nil)
	var made struct{ Entry struct{ ID string } }
	call(403, "ana", c1, "POST", "/api/compendium/mesa", m{"kind": "races", "name": "Elf", "data": m{"speed": 45}}, nil)
	call(201, "gm1", c1, "POST", "/api/compendium/mesa", m{"kind": "races", "name": "Elf", "data": m{"speed": 45}}, &made)
	call(201, "gm1", c1, "POST", "/api/compendium/mesa", m{"kind": "monsters", "name": "Bicho", "data": m{"size": "Large"}}, nil)
	for _, want := range []struct {
		who, campaign, races string
		speed                int
	}{
		{"ana", c1, "srd-5.1/elf mesa/elf livro/gnoll ", 45},
		{"bia", c2, "srd-5.1/elf ", 30},
		{"bia", c1, "srd-5.1/elf livro/gnoll ", 30}, // não participa: como quem está fora de campanha
		{"ana", "", "srd-5.1/elf livro/gnoll ", 30},
	} {
		got := strings.Fields(races(want.who, want.campaign))
		exp := strings.Fields(want.races)
		sort.Strings(got)
		sort.Strings(exp)
		if !slices.Equal(got, exp) || speed(want.who, want.campaign) != want.speed {
			t.Fatalf("%s: raças %v (quero %v), deslocamento %d (quero %d)", want.who, got, exp, speed(want.who, want.campaign), want.speed)
		}
	}
	call(200, "bia", c2, "GET", "/api/compendium/races/gnoll", nil, nil) // pacote desligado: some da lista, mas abre
	call(404, "bia", c2, "GET", "/api/compendium/monsters/bicho", nil, nil)
	call(400, "gm2", c2, "POST", "/api/maps/"+map2+"/tokens", m{"kind": "monster", "monsterSlug": "bicho", "monsterSource": "mesa"}, nil)
	call(404, "gm2", c2, "PUT", "/api/compendium/mesa/"+made.Entry.ID, m{"name": "Elf", "data": m{}}, nil)
	call(404, "gm2", c2, "DELETE", "/api/compendium/mesa/"+made.Entry.ID, nil, nil)
	call(204, "gm1", c1, "DELETE", "/api/compendium/mesa/"+made.Entry.ID, nil, nil)
	if got := speed("ana", c1); got != 30 {
		t.Fatalf("sem a regra da casa o elfo do SRD volta: %d", got)
	}

	// Tempo real: duas mesas abertas, cada uma só recebe o que é dela.
	dial := func(who, campaign string) (*websocket.Conn, error) {
		h := http.Header{"Cookie": {sessionCookie + "=t-" + who}}
		c, _, err := websocket.Dial(ctx, strings.Replace(srv.URL, "http", "ws", 1)+"/api/ws?screen=mesa&campaign="+campaign, &websocket.DialOptions{HTTPHeader: h})
		return c, err
	}
	if _, err := dial("bia", c1); err == nil {
		t.Fatal("bia entrou na mesa da campanha de que não participa")
	}
	ana, err := dial("ana", c1)
	if err != nil {
		t.Fatal(err)
	}
	bia, err := dial("bia", c2)
	if err != nil {
		t.Fatal(err)
	}
	// until lê até a condição; devolve tudo o que chegou (ou o erro: conexão caiu ou tempo esgotado).
	until := func(c *websocket.Conn, want string) (got string, err error) {
		tctx, cancel := context.WithTimeout(ctx, 3*time.Second)
		defer cancel()
		for !strings.Contains(got, want) {
			_, b, err := c.Read(tctx)
			if err != nil {
				return got, err
			}
			got += string(b) + "\n"
		}
		return got, nil
	}
	call(204, "gm1", c1, "PUT", "/api/table/active", m{"mapId": map1}, nil)
	call(204, "gm2", c2, "PUT", "/api/table/active", m{"mapId": map2}, nil)
	if got, err := until(ana, map1); err != nil || strings.Contains(got, map2) || strings.Contains(got, `"bia"`) {
		t.Fatalf("mesa da ana: %v\n%s", err, got)
	}
	if got, err := until(bia, map2); err != nil || strings.Contains(got, map1) || strings.Contains(got, `"ana"`) {
		t.Fatalf("mesa da bia: %v\n%s", err, got)
	}

	// Remover a ana: a conexão cai, o token some da mesa e a ficha continua sendo dela.
	var anaID string
	if err := pool.QueryRow(ctx, `SELECT id::text FROM users WHERE username = 'ana'`).Scan(&anaID); err != nil {
		t.Fatal(err)
	}
	call(204, "gm1", c1, "DELETE", "/api/campaigns/"+c1+"/members/"+anaID, nil, nil)
	if _, err := until(ana, "nunca chega"); err == nil || strings.Contains(err.Error(), "deadline") {
		t.Fatalf("a conexão da ana devia ter caído: %v", err)
	}
	call(404, "ana", c1, "GET", "/api/table", nil, nil)
	call(200, "ana", "", "GET", "/api/characters/"+hero, nil, nil)
	call(404, "gm1", c1, "GET", "/api/characters/"+hero, nil, nil)
	var table struct{ Tokens []any }
	call(200, "gm1", c1, "GET", "/api/table", nil, &table)
	if len(table.Tokens) != 0 {
		t.Fatalf("o token da ana ficou na mesa: %v", table.Tokens)
	}

	// Admin passa a campanha adiante; quem mestrava vira jogador. Conta de mestre não se apaga.
	var gm2ID, biaID string
	if err := pool.QueryRow(ctx, `SELECT (SELECT id::text FROM users WHERE username = 'gm2'), (SELECT id::text FROM users WHERE username = 'bia')`).Scan(&gm2ID, &biaID); err != nil {
		t.Fatal(err)
	}
	call(409, "gm1", "", "DELETE", "/api/users/"+gm2ID, nil, nil)
	call(403, "gm2", "", "PUT", "/api/admin/campaigns/"+c2+"/master", m{"userId": biaID}, nil)
	call(204, "gm1", "", "PUT", "/api/admin/campaigns/"+c2+"/master", m{"userId": biaID}, nil)
	call(200, "bia", c2, "GET", "/api/maps", nil, nil)
	call(403, "gm2", c2, "GET", "/api/maps", nil, nil)
	call(204, "gm1", "", "DELETE", "/api/users/"+gm2ID, nil, nil)
}
