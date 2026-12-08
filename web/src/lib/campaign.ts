import { createContext, useContext, useSyncExternalStore } from 'react'

// Em qual campanha esta aba está (ADR 0039). Cada pessoa entra na que quiser, então isto
// vive no navegador e vai em toda requisição (api/client.ts) e no WebSocket (api/socket.ts).
//  · sessionStorage: a aba. Duas abas podem estar em campanhas diferentes.
//  · localStorage: a última usada, para links diretos abertos numa aba nova.
// Quem abre o site pelo início (ou pelo login) começa sem campanha e escolhe uma.
const KEY = 'rpg-campaign'

let current = initial()
const listeners = new Set<() => void>()

function initial(): string | null {
  const fromURL = new URLSearchParams(location.search).get('campanha') // /mesa?campanha=… (a TV)
  const last = ['/', '/login'].includes(location.pathname) ? null : localStorage.getItem(KEY)
  const id = fromURL ?? sessionStorage.getItem(KEY) ?? last
  if (id) sessionStorage.setItem(KEY, id)
  return id
}

export const campaignId = () => current

// null = sair (logout).
export function setCampaignId(id: string | null) {
  current = id
  for (const store of [sessionStorage, localStorage]) {
    if (id) store.setItem(KEY, id)
    else store.removeItem(KEY)
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export const useCampaignId = () => useSyncExternalStore(subscribe, campaignId)

// De qual campanha vêm o compêndio e as regras desta tela (ADR 0040). É a da aba, menos na
// ficha: ela usa os pacotes da campanha DELA, mesmo aberta de dentro de outra.
// 'none' = fora de campanha (todos os pacotes, sem conteúdo da mesa).
export const ContentCampaign = createContext<string | undefined>(undefined)
export function useContentCampaign(): string {
  const tab = useCampaignId()
  return useContext(ContentCampaign) ?? tab ?? 'none'
}
