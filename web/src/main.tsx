import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { ApiError } from './api/client'
import './index.css'
import { registerServiceWorker } from './lib/pwa'
import { applySettings } from './lib/settings'
import { router } from './router'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 401/403/404 não melhoram tentando de novo; erro de rede, sim (1 vez).
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 1,
      refetchOnWindowFocus: false,
    },
  },
})

applySettings() // tema, tamanho do texto e animações deste aparelho (ADR 0046)
registerServiceWorker() // PWA (ADR 0022) — só em produção e em contexto seguro

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
