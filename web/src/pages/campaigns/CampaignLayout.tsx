import { LayoutDashboard } from 'lucide-react'
import { useEffect } from 'react'
import { NavLink, Outlet, useLocation, useParams } from 'react-router'

import { useCampaigns, useEnterCampaign, useWorld } from '../../api/hooks'
import { BackLink, ErrorBox, Loading } from '../../components/common'
import { useCampaignId } from '../../lib/campaign'
import { KINDS, campaignPath, sectionPath } from '../world/kinds'
import type { CampaignCtx } from './ctx'

// /campanhas/:cid/* (ADR 0029): a casa de uma campanha. Menu à esquerda com as
// seções do mundo; cada tela dentro dela recebe a campanha e a lista do mundo
// pelo contexto do Outlet (uma busca só, que as seções filtram).

export function CampaignLayout() {
  const { cid = '' } = useParams()
  const campaigns = useCampaigns()
  const world = useWorld({ campaign: cid })
  const campaign = campaigns.data?.find((c) => c.id === cid)
  const { pathname } = useLocation()
  // Abrir o endereço de outra campanha minha (um link que alguém mandou) entra nela.
  const current = useCampaignId()
  const enter = useEnterCampaign()
  const found = !!campaign
  useEffect(() => { if (found) enter(cid) }, [found, cid, enter])
  // no celular o menu é uma faixa que rola para o lado: mantém a seção atual à vista
  useEffect(() => {
    document.querySelector('.campaign-side nav a.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pathname])

  if (campaigns.isLoading) return <Loading />
  if (!campaign) {
    return (
      <div className="page">
        <BackLink to="/campanhas" label="Campanhas" />
        <ErrorBox error={campaigns.error ?? new Error('Campanha não encontrada.')} />
      </div>
    )
  }

  if (current !== cid) return <Loading />

  const items = world.data ?? []
  const count = (k: string) => items.filter((e) => e.kind === k).length

  return (
    <div className="campaign-hub">
      <aside className="campaign-side">
        <div className="campaign-side-head">
          <span className="label">{campaign.master ? 'Você mestra' : 'Campanha'}</span>
          <strong>{campaign.name}</strong>
        </div>
        <nav aria-label={`Seções de ${campaign.name}`}>
          <NavLink to={campaignPath(cid)} end><LayoutDashboard aria-hidden /><span>Visão geral</span></NavLink>
          {KINDS.map(({ kind, Icon, plural }) => (
            <NavLink key={kind} to={sectionPath(cid, kind)}>
              <Icon aria-hidden /><span>{plural}</span><small>{world.data ? count(kind) : ''}</small>
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="campaign-main">
        <ErrorBox error={world.error} />
        {world.isLoading ? <Loading /> : (
          <Outlet context={{ campaign, world: items, master: campaign.master } satisfies CampaignCtx} />
        )}
      </div>
    </div>
  )
}
