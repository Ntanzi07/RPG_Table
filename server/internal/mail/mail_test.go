package mail

import (
	"bufio"
	"encoding/base64"
	"io"
	"net"
	"net/mail"
	"strings"
	"testing"
)

func TestParseAddress(t *testing.T) {
	if got, err := ParseAddress(" ana@example.com "); err != nil || got != "ana@example.com" {
		t.Errorf("%q, %v", got, err)
	}
	for _, bad := range []string{"", "ana", "Ana <ana@example.com>", "a@b.com\r\nBcc: x@y.com", "a@b.com, c@d.com"} {
		if _, err := ParseAddress(bad); err == nil {
			t.Errorf("%q deveria ser recusado", bad)
		}
	}
}

// Servidor SMTP de mentira: aceita uma mensagem e devolve o conteúdo.
func TestSend(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	got := make(chan string, 1)
	go func() {
		conn, err := ln.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		r := bufio.NewReader(conn)
		say := func(s string) { _, _ = io.WriteString(conn, s+"\r\n") }
		say("220 teste")
		for {
			line, err := r.ReadString('\n')
			if err != nil {
				return
			}
			switch {
			case strings.HasPrefix(line, "DATA"):
				say("354 manda")
				var b strings.Builder
				for {
					l, err := r.ReadString('\n')
					if err != nil || l == ".\r\n" {
						break
					}
					b.WriteString(l)
				}
				got <- b.String()
				say("250 ok")
			case strings.HasPrefix(line, "QUIT"):
				say("221 tchau")
				return
			default:
				say("250 ok")
			}
		}
	}()

	_, port, _ := net.SplitHostPort(ln.Addr().String())
	body := strings.Repeat("Olá! Código de acentuação. ", 10)
	if err := (Config{Host: "127.0.0.1", Port: port, From: "mesa@example.com"}).Send("ana@example.com", "Código da senha", body); err != nil {
		t.Fatal(err)
	}
	m, err := mail.ReadMessage(strings.NewReader(<-got))
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := io.ReadAll(base64.NewDecoder(base64.StdEncoding, m.Body))
	if string(raw) != body || m.Header.Get("To") != "<ana@example.com>" {
		t.Errorf("mensagem errada: %v %q", m.Header, raw)
	}
}
