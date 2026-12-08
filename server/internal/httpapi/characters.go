package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/rules"
	"rpgtable/internal/uploads"
)

// characterInput é o que o front manda ao criar/salvar.
// rules.Sheet vem "embutido": seus campos aparecem no mesmo nível do JSON.
type characterInput struct {
	Name string `json:"name"`
	rules.Sheet
	Alignment   string         `json:"alignment"`
	XP          int            `json:"xp"`
	Currency    map[string]int `json:"currency"`
	HPCurrent   *int           `json:"hpCurrent"`
	HPTemp      int            `json:"hpTemp"`
	Story       string         `json:"story"`
	Appearance  string         `json:"appearance"`
	Personality string         `json:"personality"`
	Notes       string         `json:"notes"`
}

// characterPublic: o que qualquer participante da campanha vê (ADR 0013).
type characterPublic struct {
	ID           pgtype.UUID        `json:"id"`
	OwnerID      pgtype.UUID        `json:"ownerId"`
	OwnerName    string             `json:"ownerName"`
	Name         string             `json:"name"`
	Photo        string             `json:"photo"`
	Race         string             `json:"race"`
	RaceName     string             `json:"raceName"`
	Subrace      string             `json:"subrace"`
	Background   string             `json:"background"`
	Classes      []rules.ClassLevel `json:"classes"`
	ClassSummary string             `json:"classSummary"` // "Fighter 3 / Wizard 1"
	Level        int                `json:"level"`
	Story        string             `json:"story,omitempty"`
	Appearance   string             `json:"appearance,omitempty"`
	CanEdit      bool               `json:"canEdit"`
	CampaignID   pgtype.UUID        `json:"campaignId"` // null = fora de campanha (ADR 0028)
	CampaignName string             `json:"campaignName"`
}

// characterFull: dono e mestre veem tudo, mais o que o motor calculou.
// As escolhas ficam em "sheet" (o mesmo formato que o PUT recebe) para não
// colidir com os campos do resumo — o encoding/json DESCARTA em silêncio
// campos de mesmo nome em structs embutidos na mesma profundidade.
type characterFull struct {
	characterPublic
	Sheet    characterInput `json:"sheet"`
	Computed rules.Computed `json:"computed"`
	Session  rules.Session  `json:"session"` // painel de sessão (PV ficam em sheet)
}

// loadedCharacter: a ficha e o que quem pediu pode fazer com ela. O papel é o da campanha
// DA FICHA, não o da campanha aberta no site.
type loadedCharacter struct {
	sqlc.GetCharacterRow
	canEdit bool // dono ou mestre da campanha da ficha
	master  bool
}

// ---------- rotas ----------

func (s *Server) handleListCharacters(w http.ResponseWriter, r *http.Request) {
	me := currentUser(r)
	camp, _, err := s.findCampaign(r) // sem campanha: só as da própria pessoa
	if err != nil {
		internalError(w, err)
		return
	}
	rows, err := s.queries.ListCharacters(r.Context(), sqlc.ListCharactersParams{UserID: me.ID, CampaignID: camp.ID})
	if err != nil {
		internalError(w, err)
		return
	}
	out := make([]characterPublic, 0, len(rows))
	for _, c := range rows {
		var classes []rules.ClassLevel
		_ = json.Unmarshal(c.Classes, &classes)
		pub := s.publicView(c.CampaignID, c.ID, c.OwnerID, c.OwnerName, c.Name, c.Photo.String,
			c.Race, c.Subrace, c.Background, classes, c.OwnerID == me.ID || (camp.Master && c.CampaignID == camp.ID))
		pub.CampaignID, pub.CampaignName = c.CampaignID, c.CampaignName
		out = append(out, pub)
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleGetCharacter(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	in := rowToInput(c.GetCharacterRow)
	pub := s.publicView(c.CampaignID, c.ID, c.OwnerID, c.OwnerName, c.Name, c.Photo.String,
		c.Race, c.Subrace, c.Background, in.Classes, c.canEdit)
	pub.CampaignID, pub.CampaignName = c.CampaignID, c.CampaignName
	if !pub.CanEdit {
		pub.Story, pub.Appearance = c.Story, c.Appearance
		writeJSON(w, http.StatusOK, pub)
		return
	}
	writeJSON(w, http.StatusOK, characterFull{pub, in, s.rulesFor(c.CampaignID).Compute(in.Sheet), parseSession(c.Session)})
}

func (s *Server) handleCreateCharacter(w http.ResponseWriter, r *http.Request) {
	in, ok := readCharacter(w, r)
	if !ok {
		return
	}
	p := toParams(in)
	// Nasce na campanha em que a pessoa está (nenhuma = fora de campanha).
	camp, _, err := s.findCampaign(r)
	if err != nil {
		internalError(w, err)
		return
	}
	id, err := s.queries.CreateCharacter(r.Context(), sqlc.CreateCharacterParams{
		OwnerID: currentUser(r).ID, Name: p.Name, Race: p.Race, Subrace: p.Subrace,
		Background: p.Background, Classes: p.Classes, Alignment: p.Alignment, Xp: p.Xp,
		AbilityMethod: p.AbilityMethod, Abilities: p.Abilities, AbilityAdjust: p.AbilityAdjust,
		Skills: p.Skills, Inventory: p.Inventory, Spells: p.Spells, Currency: p.Currency,
		HpCurrent: p.HpCurrent, HpTemp: p.HpTemp, HpMaxOverride: p.HpMaxOverride, AcBonus: p.AcBonus,
		Story: p.Story, Appearance: p.Appearance, Personality: p.Personality, Notes: p.Notes,
		Choices: p.Choices, CampaignID: camp.ID,
	})
	if err != nil {
		internalError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id": id, "computed": s.rulesFor(camp.ID).Compute(in.Sheet)})
}

func (s *Server) handleUpdateCharacter(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	if !c.canEdit {
		writeError(w, http.StatusForbidden, "só o dono da ficha ou o mestre podem editar")
		return
	}
	in, ok := readCharacter(w, r)
	if !ok {
		return
	}
	p := toParams(in)
	p.ID = c.ID
	// PV atuais/temporários são da sessão (PATCH …/session, subir de nível): o PUT da ficha
	// inteira mantém os do banco, para um rascunho aberto há tempo não desfazer o dano do mestre.
	// Se a edição muda o máximo, acompanha como ao subir de nível: o ganho entra, e nunca passa do teto.
	p.HpCurrent, p.HpTemp = c.HpCurrent, c.HpTemp
	cat := s.rulesFor(c.CampaignID)
	computed := cat.Compute(in.Sheet)
	if c.HpCurrent.Valid {
		hp := rules.AdjustHP(int(c.HpCurrent.Int32), cat.Compute(rowToInput(c.GetCharacterRow).Sheet).HPMax, computed.HPMax)
		p.HpCurrent = pgtype.Int4{Int32: int32(hp), Valid: hp < computed.HPMax} // cheio = null
	}
	if _, err := s.queries.UpdateCharacter(r.Context(), p); err != nil {
		internalError(w, err)
		return
	}
	s.publishTable(r.Context(), c.CampaignID) // nome/foto do token na mesa acompanham a ficha
	s.publishHero(c.GetCharacterRow)          // tela de jogo e fichas abertas
	writeJSON(w, http.StatusOK, map[string]any{"computed": computed})
}

// POST /api/characters/preview — calcula sem salvar. O criador de ficha
// chama isto a cada escolha para mostrar o resultado na hora.
func (s *Server) handlePreviewCharacter(w http.ResponseWriter, r *http.Request) {
	// Preview não exige nome: no criador guiado o nome só vem no fim.
	in, ok := readCharacterOpts(w, r, false)
	if !ok {
		return
	}
	cat, ok := s.requestRules(w, r)
	if !ok {
		return
	}
	writeJSON(w, http.StatusOK, cat.Compute(in.Sheet))
}

func (s *Server) handleDeleteCharacter(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	if !c.canEdit {
		writeError(w, http.StatusForbidden, "só o dono da ficha ou o mestre podem apagar")
		return
	}
	photo, err := s.queries.DeleteCharacter(r.Context(), c.ID)
	if err != nil {
		internalError(w, err)
		return
	}
	s.uploads.Remove(photo.String)
	s.publishTable(r.Context(), c.CampaignID) // nome/foto do token na mesa acompanham a ficha
	w.WriteHeader(http.StatusNoContent)
}

// POST /api/characters/{id}/photo (multipart, campo "photo")
func (s *Server) handleCharacterPhoto(w http.ResponseWriter, r *http.Request) {
	c, ok := s.loadCharacter(w, r)
	if !ok {
		return
	}
	if !c.canEdit {
		writeError(w, http.StatusForbidden, "só o dono da ficha ou o mestre podem trocar a foto")
		return
	}
	name, ok := s.savePhoto(w, r)
	if !ok {
		return
	}
	old, err := s.queries.SetCharacterPhoto(r.Context(), sqlc.SetCharacterPhotoParams{
		ID: c.ID, Photo: pgtype.Text{String: name, Valid: true},
	})
	if err != nil {
		s.uploads.Remove(name)
		internalError(w, err)
		return
	}
	s.uploads.Remove(old.String)              // a foto anterior não serve mais
	s.publishTable(r.Context(), c.CampaignID) // nome/foto do token na mesa acompanham a ficha
	writeJSON(w, http.StatusOK, map[string]string{"photo": uploads.URL(name)})
}

// ---------- helpers ----------

// savePhoto guarda a imagem do campo "photo" e devolve o nome do arquivo. Em caso de erro já responde.
func (s *Server) savePhoto(w http.ResponseWriter, r *http.Request) (string, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, 6<<20) // 5 MB de imagem + folga do multipart
	file, _, err := r.FormFile("photo")
	if err != nil {
		writeError(w, http.StatusBadRequest, "envie a imagem no campo \"photo\" (máx. 5 MB)")
		return "", false
	}
	defer file.Close()
	name, err := s.uploads.Save(file)
	switch {
	case errors.Is(err, uploads.ErrNotImage):
		writeError(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, uploads.ErrTooLarge):
		writeError(w, http.StatusRequestEntityTooLarge, "a imagem passa de 5 MB")
	case err != nil:
		internalError(w, err)
	}
	return name, err == nil
}

// rulesFor: as regras de uma campanha (os pacotes + o conteúdo da mesa dela, ADR 0040).
// Ficha fora de campanha usa só os pacotes.
func (s *Server) rulesFor(campaign pgtype.UUID) *rules.Catalog {
	if !campaign.Valid {
		return s.catalog
	}
	return s.catalog.Layer(campaign.String())
}

// requestRules: as regras da campanha da requisição (criador guiado, antes de a ficha existir).
func (s *Server) requestRules(w http.ResponseWriter, r *http.Request) (*rules.Catalog, bool) {
	camp, _, err := s.findCampaign(r)
	if err != nil {
		internalError(w, err)
		return nil, false
	}
	return s.rulesFor(camp.ID), true
}

// loadCharacter: só o dono e quem está na campanha da ficha; para os outros ela não existe (404).
func (s *Server) loadCharacter(w http.ResponseWriter, r *http.Request) (c loadedCharacter, ok bool) {
	id, valid := parseUUID(r.PathValue("id"))
	if !valid {
		writeError(w, http.StatusBadRequest, "id inválido")
		return c, false
	}
	me := currentUser(r).ID
	row, err := s.queries.GetCharacter(r.Context(), id)
	var camp Campaign
	var member bool
	if err == nil {
		camp, member, err = s.campaignRole(r.Context(), row.CampaignID, me)
	}
	c = loadedCharacter{row, row.OwnerID == me || camp.Master, camp.Master}
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !c.canEdit && !member) {
		writeError(w, http.StatusNotFound, "ficha não encontrada")
		return c, false
	}
	if err != nil {
		internalError(w, err)
		return c, false
	}
	return c, true
}

func (s *Server) publicView(campaign, id, owner pgtype.UUID, ownerName, name, photo, race, subrace, bg string,
	classes []rules.ClassLevel, canEdit bool) characterPublic {
	cat := s.rulesFor(campaign)
	level := 0
	parts := []string{}
	for _, cl := range classes {
		level += cl.Level
		parts = append(parts, cat.Name("classes", cl.Class)+" "+strconv.Itoa(cl.Level))
	}
	raceName := cat.Name("races", race)
	if subrace != "" {
		raceName = cat.Name("subraces", subrace)
	}
	if classes == nil {
		classes = []rules.ClassLevel{}
	}
	return characterPublic{
		ID: id, OwnerID: owner, OwnerName: ownerName, Name: name, Photo: uploads.URL(photo),
		Race: race, RaceName: raceName, Subrace: subrace, Background: bg, Classes: classes,
		ClassSummary: strings.Join(parts, " / "), Level: level, CanEdit: canEdit,
	}
}

func readCharacter(w http.ResponseWriter, r *http.Request) (characterInput, bool) {
	return readCharacterOpts(w, r, true)
}

func readCharacterOpts(w http.ResponseWriter, r *http.Request, requireName bool) (characterInput, bool) {
	var in characterInput
	if !readJSON(w, r, &in) {
		return in, false
	}
	in.Name = strings.TrimSpace(in.Name)
	if n := utf8.RuneCountInString(in.Name); (requireName && n < 1) || n > 60 {
		writeError(w, http.StatusBadRequest, "o personagem precisa de um nome (até 60 caracteres)")
		return in, false
	}
	switch in.AbilityMethod {
	case "":
		in.AbilityMethod = "rolled"
	case "rolled", "point-buy", "standard-array":
	default:
		writeError(w, http.StatusBadRequest, "método de atributos inválido")
		return in, false
	}
	// nil vira vazio: o JSON sai como [] / {} em vez de null
	if in.Abilities == nil {
		in.Abilities = rules.Abilities{}
	}
	if in.AbilityAdjust == nil {
		in.AbilityAdjust = rules.Abilities{}
	}
	if in.Classes == nil {
		in.Classes = []rules.ClassLevel{}
	}
	if in.Skills == nil {
		in.Skills = []string{}
	}
	if in.Inventory == nil {
		in.Inventory = []rules.Item{}
	}
	for i := range in.Inventory {
		if in.Inventory[i].Qty < 1 {
			in.Inventory[i].Qty = 1
		}
	}
	if in.Spells == nil {
		in.Spells = []rules.SpellRef{}
	}
	if in.Currency == nil {
		in.Currency = map[string]int{}
	}
	normalizeChoices(&in.Choices)
	return in, true
}

func normalizeChoices(c *rules.Choices) {
	if c.RaceAbilities == nil {
		c.RaceAbilities = []string{}
	}
	if c.Proficiencies == nil {
		c.Proficiencies = []string{}
	}
	if c.Languages == nil {
		c.Languages = []string{}
	}
	if c.Features == nil {
		c.Features = map[string][]string{}
	}
}

// GET /api/builder/options?race=&subrace=&class=&background=&subclass=&level=
// Escolhas que o criador guiado deve oferecer (ver rules/builder.go).
func (s *Server) handleBuilderOptions(w http.ResponseWriter, r *http.Request) {
	cat, ok := s.requestRules(w, r)
	if !ok {
		return
	}
	q := r.URL.Query()
	level, _ := strconv.Atoi(q.Get("level"))
	writeJSON(w, http.StatusOK, cat.BuilderOptions(q.Get("race"), q.Get("subrace"), q.Get("class"), q.Get("background"), q.Get("subclass"), level))
}

// GET /api/builder/progression?class=&subclass=
// Tabela nível 1–20 da classe (e da subclasse, se vier) — ver rules/progression.go.
func (s *Server) handleBuilderProgression(w http.ResponseWriter, r *http.Request) {
	cat, ok := s.requestRules(w, r)
	if !ok {
		return
	}
	q := r.URL.Query()
	p, ok := cat.Progression(q.Get("class"), q.Get("subclass"))
	if !ok {
		writeError(w, http.StatusNotFound, "classe não encontrada")
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func toParams(in characterInput) sqlc.UpdateCharacterParams {
	j := func(v any) json.RawMessage { b, _ := json.Marshal(v); return b }
	i4 := func(p *int) pgtype.Int4 {
		if p == nil {
			return pgtype.Int4{}
		}
		return pgtype.Int4{Int32: int32(*p), Valid: true}
	}
	return sqlc.UpdateCharacterParams{
		Name: in.Name, Race: in.Race, Subrace: in.Subrace, Background: in.Background,
		Classes: j(in.Classes), Alignment: in.Alignment, Xp: int32(in.XP),
		AbilityMethod: in.AbilityMethod, Abilities: j(in.Abilities), AbilityAdjust: j(in.AbilityAdjust),
		Skills: in.Skills, Inventory: j(in.Inventory), Spells: j(in.Spells), Currency: j(in.Currency),
		HpCurrent: i4(in.HPCurrent), HpTemp: int32(in.HPTemp), HpMaxOverride: i4(in.HPMaxOverride),
		AcBonus: int32(in.ACBonus), Story: in.Story, Appearance: in.Appearance,
		Personality: in.Personality, Notes: in.Notes, Choices: j(in.Choices),
	}
}

func rowToInput(c sqlc.GetCharacterRow) characterInput {
	in := characterInput{
		Name: c.Name, Alignment: c.Alignment, XP: int(c.Xp), HPTemp: int(c.HpTemp),
		Story: c.Story, Appearance: c.Appearance, Personality: c.Personality, Notes: c.Notes,
	}
	in.Race, in.Subrace, in.Background = c.Race, c.Subrace, c.Background
	in.AbilityMethod, in.Skills, in.ACBonus = c.AbilityMethod, c.Skills, int(c.AcBonus)
	_ = json.Unmarshal(c.Classes, &in.Classes)
	_ = json.Unmarshal(c.Abilities, &in.Abilities)
	_ = json.Unmarshal(c.AbilityAdjust, &in.AbilityAdjust)
	_ = json.Unmarshal(c.Inventory, &in.Inventory)
	_ = json.Unmarshal(c.Spells, &in.Spells)
	_ = json.Unmarshal(c.Currency, &in.Currency)
	_ = json.Unmarshal(c.Choices, &in.Choices)
	normalizeChoices(&in.Choices)
	if c.HpCurrent.Valid {
		v := int(c.HpCurrent.Int32)
		in.HPCurrent = &v
	}
	if c.HpMaxOverride.Valid {
		v := int(c.HpMaxOverride.Int32)
		in.HPMaxOverride = &v
	}
	return in
}
