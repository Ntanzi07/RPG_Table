import { BookOpen, Monitor, Plus, QrCode, ScrollText } from 'lucide-react'
import { Link } from 'react-router'

import { useCharacters, useMe } from '../api/hooks'
import { ErrorBox, Loading, Page } from '../components/common'
import { InstallCard } from '../components/invite'
import { CharacterCard } from './characters/CharacterCard'

// / — Início: minhas fichas, atalhos e o que está acontecendo na mesa.
export function HomePage() {
  const { data: me } = useMe()
  const chars = useCharacters()
  const mine = chars.data?.filter((c) => c.ownerId === me?.id) ?? []

  return (
    <Page title={`Olá, ${me?.username}!`}>
      <section>
        <h2>Minhas fichas</h2>
        {chars.isLoading && <Loading />}
        <ErrorBox error={chars.error} />
        <div className="grid">
          {mine.map((c) => <CharacterCard key={c.id} c={c} />)}
          <Link to="/fichas/nova" className="card new-card"><Plus size={18} aria-hidden />Nova ficha</Link>
        </div>
      </section>

      <section className="row">
        <div className="card">
          <h3>Atalhos</h3>
          <ul className="plain shortcuts">
            <li><Link to="/compendio"><BookOpen size={18} aria-hidden /><span>Compêndio<small className="muted">magias, monstros, itens</small></span></Link></li>
            <li><Link to="/fichas"><ScrollText size={18} aria-hidden /><span>Fichas do grupo</span></Link></li>
            <li><a href="/mesa" target="_blank" rel="noreferrer"><Monitor size={18} aria-hidden /><span>Abrir a tela da mesa</span></a></li>
            <li><Link to="/convidar"><QrCode size={18} aria-hidden /><span>Convidar alguém<small className="muted">QR code</small></span></Link></li>
          </ul>
        </div>
        <InstallCard />
      </section>
    </Page>
  )
}
