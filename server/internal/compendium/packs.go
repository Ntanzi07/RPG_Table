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
	"sort"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"rpgtable/internal/db/sqlc"
)

// Pacotes próprios, com texto nosso (ADR 0024 e 0041), no formato do SRD (5e-database).
// Versionados no git, como ele.
//   - common/:   o Common Pack (antecedentes, sub-raças e subclasses da mesa)
//   - original/: o Pacote Original (o que o livro tem e o SRD não, reescrito)
//
// Cada arquivo é {"kind": "subclasses", "entries": [...]}.
// O mestre ajusta qualquer entrada pelo app criando uma da mesa com o mesmo
// slug (a da mesa vence; apagar volta ao original).

//go:embed common/*.json original/*.json
var packsFS embed.FS

// A pasta é também o source das entradas.
var packs = []struct{ source, title string }{
	{"common", "Common Pack"},
	{"original", "Pacote Original"},
}

func ImportPacks(ctx context.Context, pool *pgxpool.Pool) (total int, err error) {
	for _, p := range packs {
		n, err := importPack(ctx, pool, p.source, p.title)
		if err != nil {
			return total, err
		}
		total += n
	}
	return total, nil
}

func importPack(ctx context.Context, pool *pgxpool.Pool, source, title string) (int, error) {
	files, err := fs.Glob(packsFS, source+"/*.json")
	if err != nil {
		return 0, err
	}
	sort.Strings(files)
	h := sha256.New()
	h.Write([]byte("importer:" + importerVersion))
	var params []sqlc.UpsertEntryParams
	seen := map[string]string{} // kind/slug → arquivo (slug repetido é erro de conteúdo)
	for _, f := range files {
		raw, _ := packsFS.ReadFile(f)
		h.Write(raw)
		var file struct {
			Kind    string            `json:"kind"`
			Entries []json.RawMessage `json:"entries"`
		}
		if err := json.Unmarshal(raw, &file); err != nil {
			return 0, fmt.Errorf("%s: %w", f, err)
		}
		for _, item := range file.Entries {
			var head struct {
				Index string `json:"index"`
				Name  string `json:"name"`
			}
			if err := json.Unmarshal(item, &head); err != nil || head.Index == "" || head.Name == "" {
				return 0, fmt.Errorf("%s: entrada sem index/name", f)
			}
			key := file.Kind + "/" + head.Index
			if prev, dup := seen[key]; dup {
				return 0, fmt.Errorf("%s: %s repetido (já em %s)", f, key, prev)
			}
			seen[key] = f
			params = append(params, sqlc.UpsertEntryParams{
				Kind: file.Kind, Slug: head.Index, Name: head.Name, Source: source,
				Meta: extractMeta(file.Kind, item), Data: item,
			})
		}
	}
	version := hex.EncodeToString(h.Sum(nil))[:16]

	q := sqlc.New(pool)
	current, err := q.GetSourceVersion(ctx, source)
	if err == nil && current == version {
		return 0, nil
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return 0, err
	}
	if err := upsertSource(ctx, pool, source, title, version, params); err != nil {
		return 0, err
	}
	return len(params), nil
}
