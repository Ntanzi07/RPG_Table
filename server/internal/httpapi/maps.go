package httpapi

import (
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/uploads"
)

// Mapas (ADR 0018). Só o mestre da campanha gerencia; os participantes veem o mapa ATIVO (GET /api/table).

type mapOut struct {
	sqlc.Map
	ImageURL string `json:"imageUrl"`
}

func toMapOut(m sqlc.Map) mapOut { return mapOut{m, uploads.URL(m.Image)} }

func (s *Server) handleListMaps(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListMaps(r.Context(), currentCampaign(r).ID)
	if err != nil {
		internalError(w, err)
		return
	}
	type item struct {
		sqlc.ListMapsRow
		ImageURL string `json:"imageUrl"`
	}
	out := make([]item, 0, len(rows))
	for _, m := range rows {
		out = append(out, item{m, uploads.URL(m.Image)})
	}
	writeJSON(w, http.StatusOK, out)
}

// POST /api/maps (multipart): image, name; width/height só como reserva (WEBP).
func (s *Server) handleCreateMap(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 26<<20)
	file, _, err := r.FormFile("image")
	if err != nil {
		writeError(w, http.StatusBadRequest, "envie a imagem do mapa no campo \"image\" (máx. 25 MB)")
		return
	}
	defer file.Close()
	// battle (mapa de mesa) ou scene (imagem do lugar, fundo de roleplay)
	kind := r.FormValue("kind")
	if kind == "" {
		kind = "battle"
	}
	if kind != "battle" && kind != "scene" {
		writeError(w, http.StatusBadRequest, "tipo de mapa inválido (battle ou scene)")
		return
	}
	name := strings.TrimSpace(r.FormValue("name"))
	if n := utf8.RuneCountInString(name); n < 1 || n > 80 {
		writeError(w, http.StatusBadRequest, "o mapa precisa de um nome (até 80 caracteres)")
		return
	}
	img, err := s.mapUploads.Save(file)
	switch {
	case errors.Is(err, uploads.ErrNotImage):
		writeError(w, http.StatusBadRequest, err.Error())
		return
	case errors.Is(err, uploads.ErrTooLarge):
		writeError(w, http.StatusRequestEntityTooLarge, "a imagem passa de 25 MB")
		return
	case err != nil:
		internalError(w, err)
		return
	}
	// Dimensões: o servidor lê do arquivo; só se não conseguir (WEBP) usa as do navegador.
	width, height, err := s.mapUploads.ImageSize(img)
	if err != nil {
		width, _ = strconv.Atoi(r.FormValue("width"))
		height, _ = strconv.Atoi(r.FormValue("height"))
	}
	if width <= 0 || height <= 0 {
		s.mapUploads.Remove(img)
		writeError(w, http.StatusBadRequest, "não consegui ler o tamanho da imagem")
		return
	}
	m, err := s.queries.CreateMap(r.Context(), sqlc.CreateMapParams{Name: name, Image: img, Width: int32(width), Height: int32(height), Kind: kind, CampaignID: currentCampaign(r).ID})
	if err != nil {
		s.mapUploads.Remove(img)
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, toMapOut(m))
}

// GET /api/maps/{id} — o mapa e TODOS os tokens dele (o mestre vê os ocultos).
func (s *Server) handleGetMap(w http.ResponseWriter, r *http.Request) {
	m, ok := s.loadMap(w, r)
	if !ok {
		return
	}
	tokens, err := s.masterTokens(r.Context(), s.queries, m.ID)
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, struct {
		mapOut
		Tokens []tokenOut `json:"tokens"`
	}{toMapOut(m), tokens})
}

// PUT /api/maps/{id} — configurações do grid e regras de distância.
func (s *Server) handleUpdateMap(w http.ResponseWriter, r *http.Request) {
	old, ok := s.loadMap(w, r)
	if !ok {
		return
	}
	var in struct {
		Name        string  `json:"name"`
		GridSize    float32 `json:"gridSize"`
		GridOffsetX float32 `json:"gridOffsetX"`
		GridOffsetY float32 `json:"gridOffsetY"`
		ShowGrid    bool    `json:"showGrid"`
		FeetPerCell int32   `json:"feetPerCell"`
		Diagonal    string  `json:"diagonal"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	switch {
	case utf8.RuneCountInString(in.Name) < 1 || utf8.RuneCountInString(in.Name) > 80:
		writeError(w, http.StatusBadRequest, "nome inválido")
		return
	case in.GridSize < 10 || in.GridSize > 500:
		writeError(w, http.StatusBadRequest, "o quadrado do grid deve ter de 10 a 500 px")
		return
	case in.FeetPerCell < 1 || in.FeetPerCell > 100:
		writeError(w, http.StatusBadRequest, "pés por quadrado inválido")
		return
	case in.Diagonal != "5e" && in.Diagonal != "alt":
		writeError(w, http.StatusBadRequest, "regra de diagonal inválida")
		return
	}
	// Deslocamento além de um quadrado é o mesmo que deslocar menos: normaliza.
	in.GridOffsetX = float32(math.Mod(float64(in.GridOffsetX), float64(in.GridSize)))
	in.GridOffsetY = float32(math.Mod(float64(in.GridOffsetY), float64(in.GridSize)))
	m, err := s.queries.UpdateMapSettings(r.Context(), sqlc.UpdateMapSettingsParams{
		ID: old.ID, Name: in.Name, GridSize: in.GridSize, GridOffsetX: in.GridOffsetX, GridOffsetY: in.GridOffsetY,
		ShowGrid: in.ShowGrid, FeetPerCell: in.FeetPerCell, Diagonal: in.Diagonal,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "mapa não encontrado")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.publishTable(r.Context(), currentCampaign(r).ID) // se for o mapa da mesa, o grid muda lá na hora
	writeJSON(w, http.StatusOK, toMapOut(m))
}

// PUT /api/maps/{id}/view {cx, cy, zoom} — câmera da mesa para este mapa.
// zoom 0 = mostrar o mapa inteiro, seja qual for o tamanho do monitor.
func (s *Server) handleUpdateMapView(w http.ResponseWriter, r *http.Request) {
	m, ok := s.loadMap(w, r)
	if !ok {
		return
	}
	id := m.ID
	var raw json.RawMessage
	if !readJSON(w, r, &raw) {
		return
	}
	b, ok := parseView(raw)
	if !ok {
		writeError(w, http.StatusBadRequest, "visão inválida")
		return
	}
	n, err := s.queries.UpdateMapView(r.Context(), sqlc.UpdateMapViewParams{ID: id, View: b})
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "mapa não encontrado")
		return
	}
	s.forgetLiveView(id.String())
	s.hub.Broadcast(map[string]any{"type": "view", "mapId": id.String(), "view": b}, s.seesView(m.CampaignID.String()))
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleDeleteMap(w http.ResponseWriter, r *http.Request) {
	m, ok := s.loadMap(w, r)
	if !ok {
		return
	}
	id := m.ID
	img, err := s.queries.DeleteMap(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "mapa não encontrado")
		return
	}
	if err != nil {
		internalError(w, err)
		return
	}
	s.mapUploads.Remove(img)
	s.forgetLiveView(id.String())
	s.publishTable(r.Context(), currentCampaign(r).ID) // se era o da mesa, a mesa esvazia (ON DELETE SET NULL)
	w.WriteHeader(http.StatusNoContent)
}

// PUT /api/table/active {"mapId": "..."} ou {"mapId": null}
func (s *Server) handleSetActiveMap(w http.ResponseWriter, r *http.Request) {
	// {mapId} põe um mapa; {sceneId} põe um cenário (lugar do Mundo); os dois nulos = limpar a mesa.
	var in struct {
		MapID   *string `json:"mapId"`
		SceneID *string `json:"sceneId"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	if in.SceneID != nil {
		id, ok := parseUUID(*in.SceneID)
		if !ok {
			writeError(w, http.StatusBadRequest, "id inválido")
			return
		}
		n, err := s.queries.SetActiveScene(r.Context(), sqlc.SetActiveSceneParams{ID: currentCampaign(r).ID, SceneID: id})
		if err != nil {
			internalError(w, err)
			return
		}
		if n == 0 {
			writeError(w, http.StatusNotFound, "cenário não encontrado nesta campanha")
			return
		}
		s.live.setFrozen(currentCampaign(r).ID.String(), false)
		s.publishTable(r.Context(), currentCampaign(r).ID)
		w.WriteHeader(http.StatusNoContent)
		return
	}
	var id pgtype.UUID
	if in.MapID != nil {
		var ok bool
		if id, ok = parseUUID(*in.MapID); !ok {
			writeError(w, http.StatusBadRequest, "id inválido")
			return
		}
	}
	n, err := s.queries.SetActiveMap(r.Context(), sqlc.SetActiveMapParams{ID: currentCampaign(r).ID, MapID: id})
	if err != nil {
		internalError(w, err)
		return
	}
	if n == 0 {
		writeError(w, http.StatusNotFound, "mapa não encontrado nesta campanha")
		return
	}
	s.live.setFrozen(currentCampaign(r).ID.String(), false)
	s.publishTable(r.Context(), currentCampaign(r).ID)
	w.WriteHeader(http.StatusNoContent)
}

// GET /api/table/scenes — cenários para o painel do mestre: lugares da campanha
// que têm imagem (o banner). Só o mestre (inclui entradas secretas).
func (s *Server) handleListScenes(w http.ResponseWriter, r *http.Request) {
	rows, err := s.queries.ListScenes(r.Context(), currentCampaign(r).ID)
	if err != nil {
		internalError(w, err)
		return
	}
	out := make([]map[string]any, 0, len(rows))
	for _, e := range rows {
		out = append(out, map[string]any{
			"id": e.ID.String(), "slug": e.Slug, "title": e.Title, "imageUrl": uploads.URL(e.Image),
			"revealed": e.Revealed, "active": e.Active, "crop": e.ImageCrop,
		})
	}
	writeJSON(w, http.StatusOK, out)
}

// GET /api/table[?screen=mesa] — o que a mesa da campanha mostra agora (participantes).
func (s *Server) handleGetTable(w http.ResponseWriter, r *http.Request) {
	c := currentCampaign(r)
	t, err := s.tableSnapshot(r.Context(), c.ID)
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, tableFor(t, seesAll(c.Master, r.URL.Query().Get("screen"))))
}

// loadMap: o mapa do caminho, se for da campanha da requisição. Mapa de outra campanha = 404.
func (s *Server) loadMap(w http.ResponseWriter, r *http.Request) (sqlc.Map, bool) {
	id, ok := parseUUID(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusBadRequest, "id inválido")
		return sqlc.Map{}, false
	}
	m, err := s.queries.GetMap(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && m.CampaignID != currentCampaign(r).ID) {
		writeError(w, http.StatusNotFound, "mapa não encontrado")
		return m, false
	}
	if err != nil {
		internalError(w, err)
		return m, false
	}
	return m, true
}
