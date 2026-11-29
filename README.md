# RPG Table

Gerenciador de mesa de D&D para jogar com os primos na rede de casa:
fichas com foto e história, e um mapa da mesa (grid, tokens, névoa de guerra,
distância de movimento) exibido num monitor.

## Rodar (por enquanto)

```powershell
cd server
go run .
```

Depois abra `http://localhost:8080/api/health` — e, do celular no mesmo Wi-Fi,
um dos endereços `http://192.168.x.x:8080/api/health` que aparecem no terminal.

> Se funcionar no PC e não no celular: o Firewall do Windows está bloqueando.
> Na primeira execução ele pergunta — marque **Redes privadas**.

## Estrutura

```
server/   backend Go
web/      frontend React (próximas partes)
docs/     decisões de arquitetura
```

## Roadmap

1. [x] Esqueleto e acesso pela rede
2. [ ] Persistência + usuários e login
3. [ ] Fichas + upload de foto
4. [ ] Front React das fichas
5. [ ] Mapa: upload, grid, zoom
6. [ ] Tela da mesa em tempo real (WebSocket)
7. [ ] Tokens e movimento com distância
8. [ ] Névoa de guerra
