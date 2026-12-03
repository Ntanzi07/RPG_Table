// Package db cuida da conexão com o Postgres e das migrações.
package db

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
)

// Os arquivos .sql de migração vão DENTRO do binário. Assim a imagem Docker
// não precisa copiar a pasta, e a versão do schema sempre bate com o código.
//
//go:embed migrations/*.sql
var migrationsFS embed.FS

// Connect abre um pool de conexões e tenta de novo por até 30s.
// Mesmo com o healthcheck do compose, o banco pode demorar um pouco a
// aceitar conexões — melhor a API esperar do que cair na largada.
func Connect(ctx context.Context, url string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, fmt.Errorf("DATABASE_URL inválida: %w", err)
	}
	cfg.MaxConns = 10 // 10 usuários não precisam de mais que isso

	deadline := time.Now().Add(30 * time.Second)
	for attempt := 1; ; attempt++ {
		pool, err := pgxpool.NewWithConfig(ctx, cfg)
		if err == nil {
			if err = pool.Ping(ctx); err == nil {
				return pool, nil
			}
			pool.Close()
		}
		if time.Now().After(deadline) {
			return nil, fmt.Errorf("não consegui conectar ao banco: %w", err)
		}
		log.Printf("banco ainda não respondeu (tentativa %d): %v", attempt, err)
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(2 * time.Second):
		}
	}
}

// Migrate aplica as migrações pendentes. Roda toda vez que a API sobe;
// se já estiver tudo aplicado, não faz nada (o goose guarda a versão
// numa tabela própria, goose_db_version).
func Migrate(ctx context.Context, pool *pgxpool.Pool) error {
	// O goose fala database/sql; o stdlib do pgx faz a ponte usando o mesmo pool.
	sqlDB := stdlib.OpenDBFromPool(pool)
	defer sqlDB.Close()

	sub, err := fs.Sub(migrationsFS, "migrations")
	if err != nil {
		return err
	}
	provider, err := goose.NewProvider(goose.DialectPostgres, sqlDB, sub)
	if err != nil {
		return err
	}
	results, err := provider.Up(ctx)
	for _, r := range results {
		log.Printf("migração aplicada: %s (%s)", r.Source.Path, r.Duration.Round(time.Millisecond))
	}
	return err
}
