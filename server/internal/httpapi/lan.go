package httpapi

import (
	"net"
	"os"
	"strings"
)

// lanIPs lista os IPv4 de rede local desta máquina (192.168.x.x, 10.x...) —
// os candidatos para o QR code quando não há PUBLIC_URL (ADR 0022).
//
// Dentro do Docker isso não serve: o container só enxerga o PRÓPRIO IP
// (172.x da rede do Docker), que o celular não alcança. Nesse caso devolve
// vazio e inContainer=true, e a tela pede o PUBLIC_URL no .env.
func lanIPs() (ips []string, inContainer bool) {
	if _, err := os.Stat("/.dockerenv"); err == nil {
		return nil, true
	}
	ifaces, _ := net.Interfaces()
	for _, ifc := range ifaces {
		if ifc.Flags&net.FlagUp == 0 || ifc.Flags&net.FlagLoopback != 0 || virtualIface(ifc.Name) {
			continue
		}
		addrs, _ := ifc.Addrs()
		for _, a := range addrs {
			if ipn, ok := a.(*net.IPNet); ok {
				if ip := ipn.IP.To4(); ip != nil && ip.IsPrivate() {
					ips = append(ips, ip.String())
				}
			}
		}
	}
	return ips, false
}

// Interfaces virtuais (Docker, VMs, VPN) também têm IP privado, mas o celular não chega nelas.
func virtualIface(name string) bool {
	for _, p := range []string{"docker", "br-", "veth", "virbr", "vmnet", "vboxnet", "tailscale", "wg", "zt"} {
		if strings.HasPrefix(name, p) {
			return true
		}
	}
	return false
}
