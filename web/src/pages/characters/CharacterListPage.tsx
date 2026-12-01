import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useCharacters, useMe } from '../../api/hooks'
import { ErrorBox, Loading, Page } from '../../components/common'
import { CharacterCard } from './CharacterCard'

// /fichas — todas as fichas do grupo (resumo público).
export function CharacterListPage() {
  const { data: me } = useMe()
  const { data, isLoading, error } = useCharacters()
  const [onlyMine, setOnlyMine] = useState(false)
  const list = (data ?? []).filter((c) => !onlyMine || c.ownerId === me?.id)

  return (
    <Page title="Fichas" actions={<Link to="/fichas/nova" className="button primary"><Plus size={18} aria-hidden />Nova ficha</Link>}>
      <label className="inline">
        <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> só as minhas
      </label>
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {data && list.length === 0 && <p className="muted">Nenhuma ficha ainda.</p>}
      <div className="grid">{list.map((c) => <CharacterCard key={c.id} c={c} />)}</div>
    </Page>
  )
}
