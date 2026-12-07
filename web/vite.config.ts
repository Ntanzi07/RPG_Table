import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import pkg from './package.json' with { type: 'json' }

// Em desenvolvimento, o Vite (porta 5173) repassa /api e /uploads para o Go
// (porta 8080). Assim o navegador vê UMA origem só — igual ao nginx em produção
// (ADR 0006) — e o cookie de sessão funciona sem CORS.
export default defineConfig({
  plugins: [react()],
  // versão mostrada na tela de entrada (ADR 0037): sai do package.json
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version) },
  server: {
    host: true, // aceita acesso pela rede (testar no celular durante o dev)
    proxy: {
      '/api': { target: 'http://localhost:8080', ws: true },
      '/uploads': 'http://localhost:8080',
    },
  },
})
