import { Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { useCampaign, useCharacters, useMe } from '../../api/hooks'
import { ErrorBox, Loading, Page } from '../../components/common'
import { CharacterCard } from './CharacterCard'

// /fichas — os heróis da campanha em que a pessoa está; ?minhas=1 mostra todas as fichas
// dela, também as de outras campanhas e as guardadas.
export function CharacterListPage() {
  const { data: me } = useMe()
  const { data, isLoading, error } = useCharacters()
  const campaign = useCampaign()
  const [params, setParams] = useSearchParams()
  const onlyMine = !campaign || params.has('minhas')
  const list = (data ?? []).filter((c) => (onlyMine ? c.ownerId === me?.id : c.campaignId === campaign.id))

  return (
    <Page title="Fichas" actions={<Link to="/fichas/nova" className="button primary"><Plus size={18} aria-hidden />Nova ficha</Link>}>
      {campaign && (
        <div className="list-filters">
          <div className="chips" role="group" aria-label="Quais fichas">
            <button type="button" className={onlyMine ? '' : 'active'} aria-pressed={!onlyMine} onClick={() => setParams({}, { replace: true })}>
              Heróis de {campaign.name}
            </button>
            <button type="button" className={onlyMine ? 'active' : ''} aria-pressed={onlyMine} onClick={() => setParams({ minhas: '1' }, { replace: true })}>
              Todas as minhas
            </button>
          </div>
        </div>
      )}
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {data && list.length === 0 && (
        <p className="muted">{onlyMine ? 'Você ainda não tem fichas.' : 'Nenhum herói nesta campanha ainda. Crie uma ficha ou traga uma das suas.'}</p>
      )}
      <div className="grid">{list.map((c) => <CharacterCard key={c.id} c={c} />)}</div>
    </Page>
  )
}
