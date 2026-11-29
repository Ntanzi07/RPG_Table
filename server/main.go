// RPG Table — servidor.
//
// Parte 1: esqueleto. Só sobe o HTTP, responde /api/health
// e mostra os endereços da rede local para os primos acessarem.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	// ":8080" (sem IP) = escuta em TODAS as interfaces de rede.
	// "localhost:8080" só aceitaria conexões do próprio PC — os primos
	// nunca conseguiriam acessar.
	addr := flag.String("addr", ":8080", "endereço para escutar")
	flag.Parse()

	mux := http.NewServeMux()
	// Go 1.22+: o método faz parte do padrão da rota.
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	srv := &http.Server{
		Addr:              *addr,
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second, // evita conexões penduradas
	}

	go func() {
		printAddresses(*addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	// Desligamento limpo com Ctrl+C: termina as requisições em andamento.
	// Vai importar mais tarde, quando houver dados para gravar antes de sair.
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop
	log.Println("desligando...")
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// printAddresses lista os IPv4 das placas de rede ativas.
func printAddresses(addr string) {
	_, port, err := net.SplitHostPort(addr)
	if err != nil {
		port = "8080"
	}
	fmt.Println("==============================================")
	fmt.Println(" RPG Table rodando! Acesse por:")
	fmt.Printf("   http://localhost:%s\n", port)
	ifaces, _ := net.Interfaces()
	for _, ifc := range ifaces {
		if ifc.Flags&net.FlagUp == 0 || ifc.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, _ := ifc.Addrs()
		for _, a := range addrs {
			if ipn, ok := a.(*net.IPNet); ok && ipn.IP.To4() != nil {
				fmt.Printf("   http://%s:%s   (%s)\n", ipn.IP, port, ifc.Name)
			}
		}
	}
	fmt.Println("==============================================")
}
