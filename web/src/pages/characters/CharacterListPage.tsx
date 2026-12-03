import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useActiveCampaign, useCharacters, useMe } from '../../api/hooks'
import { ErrorBox, Loading, Page } from '../../components/common'
import { CharacterCard } from './CharacterCard'

// /fichas — todas as fichas do grupo (resumo público).
export function CharacterListPage() {
  const { data: me } = useMe()
  const { data, isLoading, error } = useCharacters()
  const campaign = useActiveCampaign()
  const [onlyMine, setOnlyMine] = useState(false)
  // por padrão, só os heróis da campanha ativa (ADR 0028); "todas" mostra também os guardados
  const [scope, setScope] = useState<'campaign' | 'all'>('campaign')
  const list = (data ?? [])
    .filter((c) => !onlyMine || c.ownerId === me?.id)
    .filter((c) => scope === 'all' || !campaign || c.campaignId === campaign.id)

  return (
    <Page title="Fichas" actions={<Link to="/fichas/nova" className="button primary"><Plus size={18} aria-hidden />Nova ficha</Link>}>
      <div className="list-filters">
        <div className="chips" role="group" aria-label="Campanha">
          <button type="button" className={scope === 'campaign' ? 'active' : ''} aria-pressed={scope === 'campaign'} onClick={() => setScope('campaign')}>
            {campaign ? `Heróis de ${campaign.name}` : 'Campanha ativa'}
          </button>
          <button type="button" className={scope === 'all' ? 'active' : ''} aria-pressed={scope === 'all'} onClick={() => setScope('all')}>Todas as fichas</button>
        </div>
        <label className="inline">
          <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> só as minhas
        </label>
      </div>
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {data && list.length === 0 && (
        <p className="muted">{scope === 'campaign' ? 'Nenhum herói nesta campanha ainda — crie uma ficha ou traga uma de "Todas as fichas".' : 'Nenhuma ficha ainda.'}</p>
      )}
      <div className="grid">{list.map((c) => <CharacterCard key={c.id} c={c} />)}</div>
    </Page>
  )
}
