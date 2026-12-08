// Guardas de rota: decidem se a tela pode abrir ou para onde redirecionar.
// Atenção: isto é só conforto de navegação. Quem PROTEGE de verdade é o backend
// (requireUser/requireAdmin/requireMaster) — o front sempre pode ser burlado.

import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { ApiError } from '../api/client'
import { useCampaign, useCampaigns, useHealth, useMe } from '../api/hooks'
import { ErrorBox, Loading } from '../components/common'

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe()
  const health = useHealth()
  const loc = useLocation()
  if (me.isLoading || health.isLoading) return <Loading />
  if (health.data?.setupNeeded) return <Navigate to="/setup" replace />
  if (me.error instanceof ApiError && me.error.status === 401) {
    return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  }
  if (!me.data) return <Loading />
  return <>{children}</>
}

// Telas de dentro de uma campanha: sem ter entrado em uma, vai escolher (ADR 0039).
export function RequireCampaign({ children }: { children: ReactNode }) {
  const list = useCampaigns()
  const campaign = useCampaign()
  if (campaign) return <>{children}</>
  if (list.isLoading) return <Loading />
  if (list.error) return <ErrorBox error={list.error} />
  return <Navigate to="/campanhas" replace />
}

// master: quem mestra a campanha em que a pessoa está.
export function RequireRole({ role, children }: { role: 'admin' | 'master'; children: ReactNode }) {
  const { data: me } = useMe()
  const campaign = useCampaign()
  const ok = role === 'admin' ? me?.isAdmin : campaign?.master
  if (!ok) {
    return (
      <div className="page">
        <h1>Sem acesso</h1>
        <p>Esta tela é só para {role === 'admin' ? 'o admin' : 'quem mestra esta campanha'}.</p>
      </div>
    )
  }
  return <>{children}</>
}

// Telas públicas (login/cadastro): se já estiver logado, vai para o início.
export function GuestOnly({ children }: { children: ReactNode }) {
  const me = useMe()
  const health = useHealth()
  if (me.isLoading || health.isLoading) return <Loading />
  if (health.data?.setupNeeded) return <Navigate to="/setup" replace />
  if (me.data) return <Navigate to="/" replace />
  return <>{children}</>
}
