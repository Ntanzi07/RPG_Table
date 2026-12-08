// Package compendium carrega o "livro" para dentro do banco.
//
// Os JSONs do SRD 5.1 (projeto 5e-database) vão embutidos no binário. Ao subir,
// a API calcula um hash desses arquivos: se for diferente do que está no banco,
// reimporta tudo numa transação. Se for igual, não faz nada (subida rápida).
package compendium

import (
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"path"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"rpgtable/internal/db/sqlc"
)

const SourceSRD = "srd-5.1"

// SourceMesa: o que o mestre cadastrou; sempre de uma campanha (ADR 0040).
const SourceMesa = "mesa"

// importerVersion entra no hash da importação. Mudou a forma de extrair o
// meta (ou qualquer transformação)? Incremente: os ARQUIVOS não mudaram, então
// sem isto o hash seria o mesmo e o banco ficaria com o meta antigo.
const importerVersion = "6" // 6: subtipos (efeito da magia, subcategoria do equipamento, subtipo do monstro)

//go:embed srd/en/*.json srd/pt-BR/*.json srd/NOTICE.md
var srdFS embed.FS

//go:embed open5e/*.json open5e/NOTICE.md
var open5eFS embed.FS

// Notice é o texto de créditos/licenças (CC-BY e OGL exigem atribuição).
func Notice() string {
	a, _ := srdFS.ReadFile("srd/NOTICE.md")
	b, _ := open5eFS.ReadFile("open5e/NOTICE.md")
	return string(a) + "\n\n---\n\n" + string(b)
}

// kindFromFile: "5e-SRD-Magic-Items.json" -> "magic-items".
// O mesmo nome usado nas URLs de referência dos dados (/api/2014/magic-items/...).
func kindFromFile(name string) string {
	k := strings.TrimSuffix(strings.TrimPrefix(name, "5e-SRD-"), ".json")
	return strings.ToLower(k)
}

// ImportSRD importa o SRD se a versão embutida for nova. Devolve quantas
// entradas foram gravadas (0 = já estava atualizado).
func ImportSRD(ctx context.Context, pool *pgxpool.Pool) (int, error) {
	files, err := fs.Glob(srdFS, "srd/en/*.json")
	if err != nil {
		return 0, err
	}
	sort.Strings(files)
	version, err := hashFiles(files)
	if err != nil {
		return 0, err
	}

	q := sqlc.New(pool)
	current, err := q.GetSourceVersion(ctx, SourceSRD)
	if err == nil && current == version {
		return 0, nil // já atualizado
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return 0, err
	}

	pt, err := loadPortuguese()
	if err != nil {
		return 0, err
	}

	var params []sqlc.UpsertEntryParams
	for _, f := range files {
		kind := kindFromFile(path.Base(f))
		raw, _ := srdFS.ReadFile(f)
		var items []json.RawMessage
		if err := json.Unmarshal(raw, &items); err != nil {
			return 0, fmt.Errorf("%s: %w", f, err)
		}
		for _, item := range items {
			var head struct {
				Index string `json:"index"`
				Name  string `json:"name"`
			}
			if err := json.Unmarshal(item, &head); err != nil || head.Index == "" {
				return 0, fmt.Errorf("%s: entrada sem index", f)
			}
			name := head.Name
			if name == "" { // ex.: níveis de classe não têm nome
				name = head.Index
			}
			p := sqlc.UpsertEntryParams{
				Kind: kind, Slug: head.Index, Name: name, Source: SourceSRD,
				Meta: extractMeta(kind, item), Data: item,
			}
			if tr, ok := pt[kind+"/"+head.Index]; ok {
				p.NamePt = pgtype.Text{String: tr.Name, Valid: tr.Name != ""}
				p.DataPt = tr.Raw
			}
			params = append(params, p)
		}
	}

	if err := upsertSource(ctx, pool, SourceSRD, "SRD 5.1 (Wizards of the Coast)", version, params); err != nil {
		return 0, err
	}
	return len(params), nil
}

// upsertSource grava todas as entradas de UMA fonte numa transação:
// upsert em lote, remove o que sumiu desta fonte e registra a versão.
func upsertSource(ctx context.Context, pool *pgxpool.Pool, source, title, version string, params []sqlc.UpsertEntryParams) error {
	start := time.Now()
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(pool).WithTx(tx)

	var batchErr error
	qtx.UpsertEntry(ctx, params).Exec(func(i int, err error) {
		if err != nil && batchErr == nil {
			batchErr = fmt.Errorf("%s/%s: %w", params[i].Kind, params[i].Slug, err)
		}
	})
	if batchErr != nil {
		return batchErr
	}
	removed, err := qtx.DeleteStaleEntries(ctx, sqlc.DeleteStaleEntriesParams{
		Source: source, UpdatedAt: pgtype.Timestamptz{Time: start, Valid: true},
	})
	if err != nil {
		return err
	}
	if err := qtx.SetSourceVersion(ctx, sqlc.SetSourceVersionParams{
		Source: source, Version: version, Entries: int32(len(params)), Title: title,
	}); err != nil {
		return err
	}
	if removed > 0 {
		log.Printf("compêndio %s: %d entradas antigas removidas", source, removed)
	}
	return tx.Commit(ctx)
}

// ImportOpen5e importa cada livro convertido por cmd/open5e-convert como uma
// fonte separada ("open5e:tob2"...). Mesmo esquema do SRD: só reimporta o
// livro cujo arquivo mudou.
func ImportOpen5e(ctx context.Context, pool *pgxpool.Pool) (map[string]int, error) {
	files, err := fs.Glob(open5eFS, "open5e/*.json")
	if err != nil {
		return nil, err
	}
	sort.Strings(files)
	q := sqlc.New(pool)
	done := map[string]int{}
	for _, f := range files {
		raw, _ := open5eFS.ReadFile(f)
		sum := sha256.Sum256(append([]byte("importer:"+importerVersion), raw...))
		version := hex.EncodeToString(sum[:])[:16]

		var book struct {
			Key      string            `json:"key"`
			Name     string            `json:"name"`
			Monsters []json.RawMessage `json:"monsters"`
			Spells   []json.RawMessage `json:"spells"`
			Items    []json.RawMessage `json:"magic-items"`
		}
		if err := json.Unmarshal(raw, &book); err != nil {
			return nil, fmt.Errorf("%s: %w", f, err)
		}
		source := "open5e:" + book.Key
		current, err := q.GetSourceVersion(ctx, source)
		if err == nil && current == version {
			continue
		}
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		var params []sqlc.UpsertEntryParams
		for kind, list := range map[string][]json.RawMessage{"monsters": book.Monsters, "spells": book.Spells, "magic-items": book.Items} {
			for _, item := range list {
				var head struct {
					Index string `json:"index"`
					Name  string `json:"name"`
				}
				if err := json.Unmarshal(item, &head); err != nil || head.Index == "" {
					return nil, fmt.Errorf("%s: entrada sem index", f)
				}
				params = append(params, sqlc.UpsertEntryParams{
					Kind: kind, Slug: head.Index, Name: head.Name, Source: source,
					Meta: extractMeta(kind, item), Data: item,
				})
			}
		}
		if err := upsertSource(ctx, pool, source, book.Name, version, params); err != nil {
			return nil, fmt.Errorf("%s: %w", source, err)
		}
		done[book.Name] = len(params)
	}
	return done, nil
}

func hashFiles(files []string) (string, error) {
	h := sha256.New()
	h.Write([]byte("importer:" + importerVersion))
	for _, f := range append(files, mustGlob("srd/pt-BR/*.json")...) {
		b, err := srdFS.ReadFile(f)
		if err != nil {
			return "", err
		}
		h.Write([]byte(f))
		h.Write(b)
	}
	return hex.EncodeToString(h.Sum(nil))[:16], nil
}

func mustGlob(p string) []string {
	m, _ := fs.Glob(srdFS, p)
	sort.Strings(m)
	return m
}

type translation struct {
	Name string
	Raw  json.RawMessage
}

// loadPortuguese indexa as traduções por "kind/slug".
func loadPortuguese() (map[string]translation, error) {
	out := map[string]translation{}
	for _, f := range mustGlob("srd/pt-BR/*.json") {
		kind := kindFromFile(path.Base(f))
		raw, _ := srdFS.ReadFile(f)
		var items []json.RawMessage
		if err := json.Unmarshal(raw, &items); err != nil {
			return nil, fmt.Errorf("%s: %w", f, err)
		}
		for _, item := range items {
			var head struct {
				Index string `json:"index"`
				Name  string `json:"name"`
			}
			_ = json.Unmarshal(item, &head)
			out[kind+"/"+head.Index] = translation{head.Name, item}
		}
	}
	return out, nil
}

// EachEmbedded percorre as entradas do SRD e dos pacotes próprios embutidos (usado nos testes do motor
// de regras, que assim não precisam de banco).
func EachEmbedded(fn func(kind, slug string, data json.RawMessage)) error {
	files, err := fs.Glob(srdFS, "srd/en/*.json")
	if err != nil {
		return err
	}
	for _, f := range files {
		kind := kindFromFile(path.Base(f))
		raw, _ := srdFS.ReadFile(f)
		var items []json.RawMessage
		if err := json.Unmarshal(raw, &items); err != nil {
			return err
		}
		for _, it := range items {
			var head struct {
				Index string `json:"index"`
			}
			_ = json.Unmarshal(it, &head)
			fn(kind, head.Index, it)
		}
	}
	// Os pacotes próprios também (os testes do motor usam o conteúdo deles).
	files, _ = fs.Glob(packsFS, "*/*.json")
	for _, f := range files {
		raw, _ := packsFS.ReadFile(f)
		var file struct {
			Kind    string            `json:"kind"`
			Entries []json.RawMessage `json:"entries"`
		}
		if err := json.Unmarshal(raw, &file); err != nil {
			return fmt.Errorf("%s: %w", f, err)
		}
		for _, it := range file.Entries {
			var head struct {
				Index string `json:"index"`
			}
			_ = json.Unmarshal(it, &head)
			fn(file.Kind, head.Index, it)
		}
	}
	return nil
}
