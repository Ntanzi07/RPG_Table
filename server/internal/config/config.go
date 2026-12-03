// Package config lê a configuração das variáveis de ambiente.
//
// Por que variáveis de ambiente (e não um arquivo)? É o padrão de containers
// (12-factor): o mesmo binário roda no seu PC e no Docker, só muda o ambiente.
package config

import (
	"errors"
	"os"
)

type Config struct {
	Addr        string // onde a API escuta, ex.: ":8080"
	DatabaseURL string // ex.: postgres://rpg:rpg@localhost:5432/rpg?sslmode=disable
	PublicURL   string // endereço que os usuários usam (vai no QR code); opcional
	UploadDir   string // onde ficam fotos e mapas (no Docker: um volume)
}

func Load() (Config, error) {
	c := Config{
		Addr:        getenv("ADDR", ":8080"),
		DatabaseURL: os.Getenv("DATABASE_URL"),
		PublicURL:   os.Getenv("PUBLIC_URL"),
		UploadDir:   getenv("UPLOAD_DIR", "./data/uploads"),
	}
	if c.DatabaseURL == "" {
		return c, errors.New("DATABASE_URL não definida (veja .env.example)")
	}
	return c, nil
}

func getenv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
