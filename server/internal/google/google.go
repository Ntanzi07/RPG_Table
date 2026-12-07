// Package google faz o "login por código" do Google (OAuth para TVs, ADR 0035): o app mostra
// um código curto, a pessoa digita em google.com/device e o servidor pergunta ao Google até
// ela confirmar. Não há endereço de retorno, então funciona sem domínio e sem HTTPS.
// https://developers.google.com/identity/protocols/oauth2/limited-input-device
package google

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type Client struct {
	ID      string // vazio = login com Google desligado
	Secret  string
	BaseURL string // vazio = Google de verdade; os testes trocam
}

func (c Client) Enabled() bool { return c.ID != "" && c.Secret != "" }

// DeviceCode: UserCode e URL vão para a tela como vieram; Device fica só no servidor.
type DeviceCode struct {
	Device    string `json:"device_code"`
	UserCode  string `json:"user_code"`
	URL       string `json:"verification_url"`
	ExpiresIn int    `json:"expires_in"` // segundos
	Interval  int    `json:"interval"`   // segundos entre perguntas
}

// Identity: quem confirmou. Sub é o id fixo da conta Google (o e-mail pode mudar).
type Identity struct {
	Sub   string
	Email string // vazio se o Google não confirmou o e-mail
	Name  string
}

var (
	ErrPending  = errors.New("ainda não confirmou")
	ErrSlowDown = errors.New("perguntando rápido demais")
	ErrDenied   = errors.New("a pessoa recusou")
)

var httpClient = &http.Client{Timeout: 10 * time.Second}

func (c Client) Start(ctx context.Context) (DeviceCode, error) {
	var out struct {
		DeviceCode
		Error     string `json:"error"`
		ErrorCode string `json:"error_code"`
	}
	status, err := c.post(ctx, "/device/code", url.Values{"client_id": {c.ID}, "scope": {"openid email profile"}}, &out)
	if err != nil {
		return DeviceCode{}, err
	}
	if status != http.StatusOK || out.Device == "" || !strings.HasPrefix(out.URL, "https://") {
		return DeviceCode{}, fmt.Errorf("google recusou o início (%d %s%s)", status, out.Error, out.ErrorCode)
	}
	out.Interval = max(out.Interval, 1)
	return out.DeviceCode, nil
}

// Poll pergunta uma vez. ErrPending/ErrSlowDown: tente depois; outro erro: acabou.
func (c Client) Poll(ctx context.Context, device string) (Identity, error) {
	var out struct {
		IDToken string `json:"id_token"`
		Error   string `json:"error"`
	}
	status, err := c.post(ctx, "/token", url.Values{
		"client_id": {c.ID}, "client_secret": {c.Secret}, "device_code": {device},
		"grant_type": {"urn:ietf:params:oauth:grant-type:device_code"},
	}, &out)
	if err != nil {
		return Identity{}, fmt.Errorf("%w (%v)", ErrPending, err) // rede caiu: o código continua valendo
	}
	switch {
	case out.Error == "authorization_pending", status >= 500:
		return Identity{}, ErrPending
	case out.Error == "slow_down":
		return Identity{}, ErrSlowDown
	case out.Error == "access_denied":
		return Identity{}, ErrDenied
	case status != http.StatusOK:
		return Identity{}, fmt.Errorf("google respondeu %d %s", status, out.Error)
	}
	return c.parseIDToken(out.IDToken)
}

// parseIDToken lê os dados sem conferir a assinatura: o token veio direto do Google por
// HTTPS (nunca passa pelo navegador). Confere só se foi emitido para este app.
func (c Client) parseIDToken(tok string) (Identity, error) {
	parts := strings.Split(tok, ".")
	if len(parts) != 3 {
		return Identity{}, errors.New("google não mandou o id_token")
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return Identity{}, err
	}
	var cl struct {
		Aud           string `json:"aud"`
		Sub           string `json:"sub"`
		Email         string `json:"email"`
		EmailVerified bool   `json:"email_verified"`
		Name          string `json:"name"`
	}
	if err := json.Unmarshal(raw, &cl); err != nil {
		return Identity{}, err
	}
	if cl.Aud != c.ID || cl.Sub == "" {
		return Identity{}, errors.New("id_token de outro app")
	}
	if !cl.EmailVerified {
		cl.Email = ""
	}
	return Identity{Sub: cl.Sub, Email: cl.Email, Name: cl.Name}, nil
}

func (c Client) post(ctx context.Context, path string, form url.Values, out any) (int, error) {
	base := c.BaseURL
	if base == "" {
		base = "https://oauth2.googleapis.com"
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+path, strings.NewReader(form.Encode()))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := httpClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	err = json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(out)
	if err != nil && res.StatusCode != http.StatusOK {
		err = nil // erro sem JSON: o status basta
	}
	return res.StatusCode, err
}
