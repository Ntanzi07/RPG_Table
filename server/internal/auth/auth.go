// Package auth tem a parte "pura" da autenticação: hash de senha e tokens.
// Não sabe nada de HTTP nem de banco — fácil de testar e de trocar.
package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
)

// ---------- senhas (bcrypt, ADR 0010) ----------

// bcrypt.DefaultCost (10) ≈ 50–100 ms por hash: lento o bastante para
// atrapalhar quem tenta adivinhar senhas, rápido o bastante para o login.
const bcryptCost = bcrypt.DefaultCost

func HashPassword(pw string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(pw), bcryptCost)
	return string(b), err
}

func CheckPassword(hash, pw string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(pw)) == nil
}

// dummyHash é usado quando o usuário não existe: comparamos mesmo assim,
// para a resposta demorar o mesmo tempo e não revelar quais nomes existem.
var dummyHash, _ = HashPassword("usuario-que-nao-existe")

func CheckPasswordDummy(pw string) { _ = CheckPassword(dummyHash, pw) }

// ---------- validação ----------

func NormalizeUsername(s string) (string, error) {
	s = strings.TrimSpace(s)
	n := utf8.RuneCountInString(s)
	if n < 2 || n > 32 {
		return "", errors.New("o nome deve ter de 2 a 32 caracteres")
	}
	if strings.Contains(s, "@") { // o login aceita nome ou e-mail: um nome não pode parecer e-mail
		return "", errors.New("o nome não pode ter @")
	}
	return s, nil
}

func ValidatePassword(pw string) error {
	if len(pw) < 4 {
		return errors.New("a senha deve ter pelo menos 4 caracteres")
	}
	if len(pw) > 72 { // limite do bcrypt, em bytes
		return errors.New("a senha deve ter no máximo 72 caracteres")
	}
	return nil
}

// ---------- tokens de sessão ----------

// NewToken gera 32 bytes aleatórios (256 bits) em base64 para o cookie.
// Devolve também o hash, que é o que vai para o banco.
func NewToken() (token string, hash []byte, err error) {
	b := make([]byte, 32)
	if _, err = rand.Read(b); err != nil {
		return "", nil, err
	}
	token = base64.RawURLEncoding.EncodeToString(b)
	return token, HashToken(token), nil
}

// NewCode: 8 dígitos para digitar ("esqueci a senha"). É curto, então só é seguro
// com prazo e limite de tentativas (queries/password_resets.sql).
func NewCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(100_000_000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%08d", n), nil
}

// HashToken: SHA-256 basta aqui (diferente de senha). O token já é
// aleatório e longo, então não dá para adivinhar por força bruta.
func HashToken(token string) []byte {
	h := sha256.Sum256([]byte(token))
	return h[:]
}
