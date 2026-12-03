import { Navigate, useParams } from 'react-router'

import { useActiveCampaign, useCampaigns } from '../../api/hooks'
import { Loading } from '../../components/common'
import { campaignPath, entryPath } from '../world/kinds'

// Endereços antigos (/mundo, /mundo/:slug) levam ao mundo da campanha ativa
// (ADR 0029). Links salvos e o QR da mesa continuam funcionando.
export function OldWorldRedirect() {
  const { slug } = useParams()
  const { isLoading } = useCampaigns()
  const active = useActiveCampaign()
  if (isLoading) return <Loading />
  if (!active) return <Navigate to="/campanhas" replace />
  return <Navigate to={slug ? entryPath(active.id, slug) : campaignPath(active.id)} replace />
}
