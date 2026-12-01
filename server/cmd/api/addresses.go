package main

import (
	"fmt"
	"net"

	"rpgtable/internal/config"
)

// printAddresses mostra por onde acessar.
// Atenção: dentro do Docker estes IPs são os do CONTAINER, não do notebook.
// Por isso existe PUBLIC_URL — quando definida, é ela que vale.
func printAddresses(cfg config.Config) {
	fmt.Println("==============================================")
	fmt.Println(" RPG Table — API no ar")
	if cfg.PublicURL != "" {
		fmt.Printf("   endereço público: %s\n", cfg.PublicURL)
	}
	_, port, err := net.SplitHostPort(cfg.Addr)
	if err != nil {
		port = "8080"
	}
	ifaces, _ := net.Interfaces()
	for _, ifc := range ifaces {
		if ifc.Flags&net.FlagUp == 0 {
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
