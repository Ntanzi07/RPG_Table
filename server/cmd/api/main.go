// Comando api: só "liga os fios" — config, banco, migrações e HTTP.
// A lógica fica em internal/, que nenhum outro módulo Go pode importar.
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os/signal"
	"syscall"
	"time"

	"rpgtable/internal/compendium"
	"rpgtable/internal/config"
	"rpgtable/internal/db"
	"rpgtable/internal/db/sqlc"
	"rpgtable/internal/httpapi"
	"rpgtable/internal/rules"
	"rpgtable/internal/uploads"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}

	// ctx é cancelado no Ctrl+C / docker stop (SIGTERM).
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()

	if err := db.Migrate(ctx, pool); err != nil {
		log.Fatalf("migrações: %v", err)
	}

	// O "livro" embutido no binário: importa só se a versão mudou.
	t := time.Now()
	n, err := compendium.ImportSRD(ctx, pool)
	if err != nil {
		log.Fatalf("compêndio: %v", err)
	}
	if n > 0 {
		log.Printf("compêndio SRD importado: %d entradas (%s)", n, time.Since(t).Round(time.Millisecond))
	} else {
		log.Println("compêndio SRD já atualizado")
	}
	books, err := compendium.ImportOpen5e(ctx, pool)
	if err != nil {
		log.Fatalf("compêndio Open5e: %v", err)
	}
	for name, n := range books {
		log.Printf("Open5e importado: %s (%d entradas)", name, n)
	}
	if n, err := compendium.ImportPacks(ctx, pool); err != nil {
		log.Fatalf("pacotes próprios: %v", err)
	} else if n > 0 {
		log.Printf("pacotes próprios importados (%d entradas)", n)
	}

	// Cache do compêndio para o motor de regras (ADR 0013).
	catalog := rules.NewCatalog()
	rows, err := sqlc.New(pool).ListRuleEntries(ctx, rules.Kinds)
	if err != nil {
		log.Fatalf("carregando regras: %v", err)
	}
	for _, e := range rows {
		if e.CampaignID.Valid { // conteúdo da mesa: só vale na campanha dele
			catalog.Layer(e.CampaignID.String()).Put(e.Kind, e.Slug, e.Data)
		} else {
			catalog.Put(e.Kind, e.Slug, e.Data)
		}
	}
	log.Printf("motor de regras: %d entradas em memória", catalog.Len())

	up, err := uploads.New(cfg.UploadDir, 5<<20) // fotos até 5 MB
	if err != nil {
		log.Fatalf("pasta de uploads: %v", err)
	}

	api := httpapi.New(pool, catalog, up)
	api.PublicURL = cfg.PublicURL
	api.Google = cfg.Google
	if cfg.Mail.Enabled() {
		api.SendMail = cfg.Mail.Send
	}

	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           api.Routes(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		printAddresses(cfg)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	<-ctx.Done()
	log.Println("desligando...")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
	api.Shutdown() // grava a última câmera e derruba os WebSockets (o Shutdown acima não fecha conexões sequestradas)
}
