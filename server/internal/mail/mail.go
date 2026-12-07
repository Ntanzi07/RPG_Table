// Package mail envia e-mails de texto por SMTP (ADR 0034). Só a biblioteca padrão.
package mail

import (
	"crypto/tls"
	"encoding/base64"
	"errors"
	"fmt"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"strings"
	"time"
)

const timeout = 20 * time.Second // o smtp.SendMail da stdlib não tem prazo; por isso não é usado

type Config struct {
	Host string // smtp.gmail.com (vazio = e-mail desligado)
	Port string // 587 (STARTTLS) ou 465 (TLS direto)
	User string
	Pass string
	From string // vazio = User
}

func (c Config) Enabled() bool { return c.Host != "" }

// ParseAddress aceita só o endereço puro (sem "Nome <a@b>") e devolve sem espaços em volta.
func ParseAddress(s string) (string, error) {
	s = strings.TrimSpace(s)
	a, err := mail.ParseAddress(s)
	if err != nil || a.Address != s || len(s) > 254 || strings.ContainsAny(s, "\r\n\" ") {
		return "", errors.New("e-mail inválido")
	}
	return s, nil
}

// Send entrega a mensagem ou devolve o erro do servidor.
func (c Config) Send(to, subject, body string) error {
	from := c.From
	if from == "" {
		from = c.User
	}
	for _, a := range []string{from, to} {
		if _, err := ParseAddress(a); err != nil {
			return fmt.Errorf("endereço %q: %w", a, err)
		}
	}

	addr := net.JoinHostPort(c.Host, c.Port)
	tlsCfg := &tls.Config{ServerName: c.Host}
	conn, err := net.DialTimeout("tcp", addr, timeout)
	if err != nil {
		return err
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(timeout))
	if c.Port == "465" {
		conn = tls.Client(conn, tlsCfg)
	}
	cl, err := smtp.NewClient(conn, c.Host)
	if err != nil {
		return err
	}
	defer cl.Close()
	if ok, _ := cl.Extension("STARTTLS"); ok && c.Port != "465" {
		if err := cl.StartTLS(tlsCfg); err != nil {
			return err
		}
	}
	if c.User != "" {
		// PlainAuth se recusa a mandar a senha sem criptografia (fora do localhost).
		if err := cl.Auth(smtp.PlainAuth("", c.User, c.Pass, c.Host)); err != nil {
			return err
		}
	}
	if err := cl.Mail(from); err != nil {
		return err
	}
	if err := cl.Rcpt(to); err != nil {
		return err
	}
	w, err := cl.Data()
	if err != nil {
		return err
	}
	if _, err := w.Write(message(from, to, subject, body)); err != nil {
		return err
	}
	if err := w.Close(); err != nil {
		return err
	}
	_ = cl.Quit() // a mensagem já foi aceita
	return nil
}

func message(from, to, subject, body string) []byte {
	var b strings.Builder
	fmt.Fprintf(&b, "From: %s <%s>\r\nTo: <%s>\r\n", mime.QEncoding.Encode("utf-8", "RPG Table"), from, to)
	fmt.Fprintf(&b, "Subject: %s\r\nDate: %s\r\n", mime.QEncoding.Encode("utf-8", subject), time.Now().Format(time.RFC1123Z))
	b.WriteString("MIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n")
	enc := base64.StdEncoding.EncodeToString([]byte(body))
	for len(enc) > 76 { // limite de linha do MIME
		b.WriteString(enc[:76] + "\r\n")
		enc = enc[76:]
	}
	b.WriteString(enc + "\r\n")
	return []byte(b.String())
}
