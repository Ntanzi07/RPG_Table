import { Navigate, useParams } from 'react-router'

import { useCampaign, useCampaigns } from '../../api/hooks'
import { Loading } from '../../components/common'
import { campaignPath, entryPath } from '../world/kinds'

// Endereços antigos (/mundo, /mundo/:slug) levam ao mundo da campanha em que a pessoa
// está (ADR 0029 e 0039).
export function OldWorldRedirect() {
  const { slug } = useParams()
  const { isLoading } = useCampaigns()
  const campaign = useCampaign()
  if (isLoading) return <Loading />
  if (!campaign) return <Navigate to="/campanhas" replace />
  return <Navigate to={slug ? entryPath(campaign.id, slug) : campaignPath(campaign.id)} replace />
}
