import { useOutletContext } from 'react-router'
import type { Campaign, WorldItem } from '../../api/types'

// O que a casa da campanha (CampaignLayout) passa para as telas de dentro:
// a campanha e a lista do mundo dela (uma busca só, que as seções filtram).
export type CampaignCtx = { campaign: Campaign; world: WorldItem[]; master: boolean }
export const useCampaignCtx = () => useOutletContext<CampaignCtx>()
