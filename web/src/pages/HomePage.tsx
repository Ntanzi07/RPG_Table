import { BookOpen, Castle, Monitor, Plus, QrCode, ScrollText } from 'lucide-react'
import { Link } from 'react-router'

import { useCampaign, useCharacters, useMe } from '../api/hooks'
import { ErrorBox, Loading, Page } from '../components/common'
import { CharacterCard } from './characters/CharacterCard'
import { campaignPath, tablePath } from './world/kinds'

// / — Início da campanha em que a pessoa entrou: as minhas fichas nela e atalhos.
export function HomePage() {
  const { data: me } = useMe()
  const campaign = useCampaign()! // RequireCampaign garante
  const chars = useCharacters()
  const mine = chars.data?.filter((c) => c.ownerId === me?.id) ?? []
  const here = mine.filter((c) => c.campaignId === campaign.id)
  const others = mine.length - here.length

  return (
    <Page title={`Olá, ${me?.username}!`}>
      <section>
        <h2>Minhas fichas em {campaign.name}</h2>
        {chars.isLoading && <Loading />}
        <ErrorBox error={chars.error} />
        <div className="grid">
          {here.map((c) => <CharacterCard key={c.id} c={c} />)}
          <Link to="/fichas/nova" className="card new-card"><Plus size={18} aria-hidden />Nova ficha</Link>
        </div>
        {others > 0 && (
          <p className="muted">
            Você tem {others === 1 ? 'mais uma ficha' : `mais ${others} fichas`} fora desta campanha. <Link to="/fichas?minhas=1">Ver todas</Link>
          </p>
        )}
      </section>

      <section className="card">
        <h3>Atalhos</h3>
        <ul className="plain shortcuts">
          <li><Link to={campaignPath(campaign.id)}><Castle size={18} aria-hidden /><span>Mundo de {campaign.name}</span></Link></li>
          <li><Link to="/compendio"><BookOpen size={18} aria-hidden /><span>Compêndio<small className="muted">magias, monstros, itens</small></span></Link></li>
          <li><Link to="/fichas"><ScrollText size={18} aria-hidden /><span>Fichas do grupo</span></Link></li>
          <li><a href={tablePath(campaign.id)} target="_blank" rel="noreferrer"><Monitor size={18} aria-hidden /><span>Abrir a tela da mesa</span></a></li>
          <li><Link to="/convidar"><QrCode size={18} aria-hidden /><span>Convidar alguém<small className="muted">QR code</small></span></Link></li>
        </ul>
      </section>
    </Page>
  )
}
