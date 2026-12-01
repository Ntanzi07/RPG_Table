import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Em desenvolvimento, o Vite (porta 5173) repassa /api e /uploads para o Go
// (porta 8080). Assim o navegador vê UMA origem só — igual ao nginx em produção
// (ADR 0006) — e o cookie de sessão funciona sem CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // aceita acesso pela rede (testar no celular durante o dev)
    proxy: {
      '/api': { target: 'http://localhost:8080', ws: true },
      '/uploads': 'http://localhost:8080',
    },
  },
})
