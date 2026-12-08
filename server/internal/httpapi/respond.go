package httpapi

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// Formato padrão de erro da API: {"error": "mensagem em português"}.
// As mensagens aparecem para os jogadores, por isso em português.

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

// internalError registra o erro real no log, mas devolve só uma mensagem
// genérica: detalhes do banco não devem vazar para o cliente.
func internalError(w http.ResponseWriter, err error) {
	log.Printf("erro interno: %v", err)
	writeError(w, http.StatusInternalServerError, "erro interno")
}

func readJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido")
		return false
	}
	return true
}

// limitBody: nenhum JSON da API precisa de mais que 1 MB.
// Uploads (multipart) definem o próprio limite no handler.
func limitBody(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/") {
			r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
		}
		next.ServeHTTP(w, r)
	})
}

// isUniqueViolation identifica o erro 23505 do Postgres (violação de índice único).
func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// isForeignKeyViolation: a linha ainda é usada por outra, ou aponta para uma que não existe.
// (23001 é o código do ON DELETE RESTRICT a partir do Postgres 18.)
func isForeignKeyViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && (pgErr.Code == "23503" || pgErr.Code == "23001")
}

func parseUUID(s string) (pgtype.UUID, bool) {
	var id pgtype.UUID
	return id, id.Scan(s) == nil
}
