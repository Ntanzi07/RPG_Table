// Package uploads guarda imagens (fotos de personagem, mais tarde mapas) no disco.
//
// Por que disco e não o banco? Imagens são grandes e só precisam ser servidas
// como arquivo; no banco elas incham backups e cada leitura passa pela API.
// No Docker, a pasta é um volume — sobrevive a rebuilds (ADR 0013).
package uploads

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"image"
	_ "image/gif" // registram os decodificadores usados por image.DecodeConfig
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

var ErrNotImage = errors.New("envie uma imagem PNG, JPG, WEBP ou GIF")
var ErrTooLarge = errors.New("imagem maior que o limite")

// O tipo é detectado pelos BYTES do arquivo, não pela extensão ou pelo
// Content-Type que o navegador mandou — os dois podem mentir.
var allowed = map[string]string{
	"image/png":  ".png",
	"image/jpeg": ".jpg",
	"image/webp": ".webp",
	"image/gif":  ".gif",
}

type Store struct {
	dir string
	max int64
}

func New(dir string, maxBytes int64) (*Store, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	return &Store{dir: dir, max: maxBytes}, nil
}

// Save grava a imagem com um nome aleatório e devolve esse nome.
// Nome aleatório: ninguém adivinha arquivos dos outros nem sobrescreve nada.
func (s *Store) Save(r io.Reader) (string, error) {
	head := make([]byte, 512)
	n, err := io.ReadFull(r, head)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) {
		return "", ErrNotImage
	}
	ext, ok := allowed[http.DetectContentType(head[:n])]
	if !ok {
		return "", ErrNotImage
	}
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	name := hex.EncodeToString(b) + ext

	f, err := os.Create(filepath.Join(s.dir, name))
	if err != nil {
		return "", err
	}
	// Copia no máximo max+1 bytes: se passar, sabemos que estourou.
	written, err := io.Copy(f, io.LimitReader(io.MultiReader(bytes.NewReader(head[:n]), r), s.max+1))
	f.Close()
	if err == nil && written > s.max {
		err = ErrTooLarge
	}
	if err != nil {
		os.Remove(filepath.Join(s.dir, name))
		return "", err
	}
	return name, nil
}

// WithLimit devolve um Store na mesma pasta com outro limite de tamanho
// (fotos: 5 MB; mapas: 25 MB).
func (s *Store) WithLimit(maxBytes int64) *Store {
	return &Store{dir: s.dir, max: maxBytes}
}

// ImageSize lê só o cabeçalho da imagem para saber largura e altura.
// Funciona para PNG, JPEG e GIF (decodificadores da biblioteca padrão);
// WEBP devolve erro e quem chamou decide o que fazer.
func (s *Store) ImageSize(name string) (int, int, error) {
	if !valid(name) {
		return 0, 0, ErrNotImage
	}
	f, err := os.Open(filepath.Join(s.dir, name))
	if err != nil {
		return 0, 0, err
	}
	defer f.Close()
	cfg, _, err := image.DecodeConfig(f)
	return cfg.Width, cfg.Height, err
}

func (s *Store) Remove(name string) {
	if valid(name) {
		_ = os.Remove(filepath.Join(s.dir, name))
	}
}

// Handler serve GET /uploads/{name}. Só nomes simples: nada de "../".
func (s *Store) Handler() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		name := r.PathValue("name")
		if !valid(name) {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		// O nome muda a cada upload, então o arquivo nunca muda: cache longo.
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		http.ServeFile(w, r, filepath.Join(s.dir, name))
	}
}

func valid(name string) bool {
	return name != "" && !strings.ContainsAny(name, `/\`) && !strings.HasPrefix(name, ".")
}

func URL(name string) string {
	if name == "" {
		return ""
	}
	return "/uploads/" + name
}
