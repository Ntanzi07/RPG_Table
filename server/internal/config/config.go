// Package config lê a configuração das variáveis de ambiente.
//
// Por que variáveis de ambiente (e não um arquivo)? É o padrão de containers
// (12-factor): o mesmo binário roda no seu PC e no Docker, só muda o ambiente.
package config

import (
	"errors"
	"os"
	"strings"

	"rpgtable/internal/google"
	"rpgtable/internal/mail"
)

type Config struct {
	Addr        string        // onde a API escuta, ex.: ":8080"
	DatabaseURL string        // ex.: postgres://rpg:rpg@localhost:5432/rpg?sslmode=disable
	PublicURL   string        // endereço que os usuários usam (vai no QR code); opcional
	UploadDir   string        // onde ficam fotos e mapas (no Docker: um volume)
	Mail        mail.Config   // SMTP do "esqueci a senha"; opcional
	Google      google.Client // login com Google; opcional
}

func Load() (Config, error) {
	c := Config{
		Addr:        getenv("ADDR", ":8080"),
		DatabaseURL: os.Getenv("DATABASE_URL"),
		PublicURL:   os.Getenv("PUBLIC_URL"),
		UploadDir:   getenv("UPLOAD_DIR", "./data/uploads"),
		Google:      google.Client{ID: os.Getenv("GOOGLE_CLIENT_ID"), Secret: os.Getenv("GOOGLE_CLIENT_SECRET")},
		Mail: mail.Config{
			Host: os.Getenv("SMTP_HOST"),
			Port: getenv("SMTP_PORT", "587"),
			User: os.Getenv("SMTP_USER"),
			Pass: os.Getenv("SMTP_PASS"),
			From: os.Getenv("SMTP_FROM"),
		},
	}
	if c.Mail.Host == "smtp.gmail.com" { // o Google mostra a senha de app em blocos: "abcd efgh ijkl mnop"
		c.Mail.Pass = strings.ReplaceAll(c.Mail.Pass, " ", "")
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
