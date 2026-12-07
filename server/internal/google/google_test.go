package google

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func token(claims string) string {
	return "x." + base64.RawURLEncoding.EncodeToString([]byte(claims)) + ".y"
}

func TestDeviceFlow(t *testing.T) {
	status, body := 0, ""
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/device/code" {
			fmt.Fprint(w, `{"device_code":"D","user_code":"AB-CD","verification_url":"https://www.google.com/device","expires_in":1800,"interval":5}`)
			return
		}
		if r.FormValue("device_code") != "D" || r.FormValue("client_secret") != "segredo" {
			t.Errorf("pedido errado: %v", r.Form)
		}
		w.WriteHeader(status)
		fmt.Fprint(w, body)
	}))
	defer srv.Close()
	c := Client{ID: "app", Secret: "segredo", BaseURL: srv.URL}
	ctx := context.Background()

	dc, err := c.Start(ctx)
	if err != nil || dc.UserCode != "AB-CD" || dc.Interval != 5 {
		t.Fatalf("%+v %v", dc, err)
	}
	for _, x := range []struct {
		status int
		body   string
		want   error
	}{
		{428, `{"error":"authorization_pending"}`, ErrPending},
		{503, `fora do ar`, ErrPending},
		{403, `{"error":"slow_down"}`, ErrSlowDown},
		{403, `{"error":"access_denied"}`, ErrDenied},
	} {
		status, body = x.status, x.body
		if _, err := c.Poll(ctx, "D"); !errors.Is(err, x.want) {
			t.Errorf("%s: %v, queria %v", x.body, err, x.want)
		}
	}
	status, body = 400, `{"error":"invalid_grant"}`
	if _, err := c.Poll(ctx, "D"); err == nil || errors.Is(err, ErrPending) {
		t.Errorf("código vencido deveria encerrar: %v", err)
	}

	status, body = 200, `{"id_token":"`+token(`{"aud":"app","sub":"1","email":"a@example.com","email_verified":true,"name":"Ana"}`)+`"}`
	if id, err := c.Poll(ctx, "D"); err != nil || id != (Identity{"1", "a@example.com", "Ana"}) {
		t.Errorf("%+v %v", id, err)
	}
	body = `{"id_token":"` + token(`{"aud":"app","sub":"1","email":"a@example.com"}`) + `"}`
	if id, _ := c.Poll(ctx, "D"); id.Email != "" {
		t.Error("e-mail não confirmado deveria ser ignorado")
	}
	body = `{"id_token":"` + token(`{"aud":"outro","sub":"1"}`) + `"}`
	if _, err := c.Poll(ctx, "D"); err == nil {
		t.Error("token de outro app deveria ser recusado")
	}
}
