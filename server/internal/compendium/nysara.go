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

// Pacote Nysara (ADR 0024): sub-raças, traços e subclasses ORIGINAIS da mesa,
// no mesmo formato do SRD (5e-database), para o motor de regras e o criador
// guiado funcionarem sem código novo. Versionado no git, como o SRD.
//
// Cada arquivo em nysara/ é {"kind": "subclasses", "entries": [...]}.
// O mestre ajusta qualquer entrada pelo app criando uma da mesa com o mesmo
// slug (a da mesa vence; apagar volta ao original).

const SourceNysara = "nysara"

//go:embed nysara/*.json
var nysaraFS embed.FS

func ImportNysara(ctx context.Context, pool *pgxpool.Pool) (int, error) {
	files, err := fs.Glob(nysaraFS, "nysara/*.json")
	if err != nil {
		return 0, err
	}
	sort.Strings(files)
	h := sha256.New()
	h.Write([]byte("importer:" + importerVersion))
	var params []sqlc.UpsertEntryParams
	seen := map[string]string{} // kind/slug → arquivo (slug repetido é erro de conteúdo)
	for _, f := range files {
		raw, _ := nysaraFS.ReadFile(f)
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
				Kind: file.Kind, Slug: head.Index, Name: head.Name, Source: SourceNysara,
				Meta: extractMeta(file.Kind, item), Data: item,
			})
		}
	}
	version := hex.EncodeToString(h.Sum(nil))[:16]

	q := sqlc.New(pool)
	current, err := q.GetSourceVersion(ctx, SourceNysara)
	if err == nil && current == version {
		return 0, nil
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return 0, err
	}
	if err := upsertSource(ctx, pool, SourceNysara, "Pacote Nysara (conteúdo original da mesa)", version, params); err != nil {
		return 0, err
	}
	return len(params), nil
}
