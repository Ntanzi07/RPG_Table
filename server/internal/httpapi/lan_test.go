package httpapi

import "testing"

// Interfaces do Docker/VM/VPN têm IP privado, mas o celular do usuário não chega nelas.
func TestVirtualIface(t *testing.T) {
	for _, n := range []string{"docker0", "br-1a2b3c", "veth12ab", "virbr0", "tailscale0", "wg0"} {
		if !virtualIface(n) {
			t.Errorf("%s deveria ser virtual", n)
		}
	}
	for _, n := range []string{"eth0", "wlan0", "wlp2s0", "enp3s0", "Wi-Fi"} {
		if virtualIface(n) {
			t.Errorf("%s é uma placa de rede de verdade", n)
		}
	}
}
