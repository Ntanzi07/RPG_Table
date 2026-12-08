import { Crown, Plus, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useCampaigns, useCharacters, useEnterCampaign } from '../../api/hooks'
import type { User } from '../../api/types'
import { ErrorBox, Loading } from '../../components/common'
import { CharacterCard } from '../characters/CharacterCard'

export function MyCharacters({ me }: { me: User }) {
  const { data, isLoading, error } = useCharacters()
  const mine = data?.filter((c) => c.ownerId === me.id)
  return (
    <section>
      <div className="section-head">
        <h3>Fichas</h3>
        <Link to="/fichas/nova" className="button"><Plus size={16} aria-hidden />Nova ficha</Link>
      </div>
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {mine?.length === 0 && <p className="muted">Você ainda não tem fichas.</p>}
      <div className="grid">{mine?.map((c) => <CharacterCard key={c.id} c={c} />)}</div>
    </section>
  )
}

export function MyCampaigns() {
  const { data, isLoading, error } = useCampaigns()
  const enter = useEnterCampaign()
  const nav = useNavigate()
  return (
    <section>
      <div className="section-head">
        <h3>Campanhas</h3>
        <Link to="/campanhas" className="button">Ver campanhas</Link>
      </div>
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {data?.length === 0 && <p className="muted">Nenhuma ainda. Crie a sua ou peça ao mestre para adicionar você.</p>}
      <ul className="plain member-list">
        {data?.map((c) => (
          <li key={c.id}>
            {c.master ? <Crown size={18} aria-hidden /> : <UserRound size={18} aria-hidden />}
            <span>
              <strong>{c.name}</strong>
              <small className="muted">{c.master ? 'Você é o mestre' : `Você joga · mestre: ${c.masterName || 'ninguém'}`}</small>
            </span>
            <button type="button" aria-label={`Entrar em ${c.name}`} onClick={() => { enter(c.id); nav('/') }}>Entrar</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
