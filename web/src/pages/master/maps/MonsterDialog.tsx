import { GiSpikedDragonHead } from 'react-icons/gi'
import { useEntry } from '../../../api/hooks'
import { ErrorBox, Loading } from '../../../components/common'
import { InfoDialog } from '../../../components/InfoDialog'
import { displayName } from '../../../lib/format'
import { MonsterView } from '../../compendium/EntryPage'

// A ficha do monstro por cima do mapa: consultar sem sair da sessão.
export function MonsterDialog({ slug, onClose }: { slug: string | null; onClose: () => void }) {
  const { data, isLoading, error } = useEntry('monsters', slug ?? '', !!slug)
  return (
    <InfoDialog open={!!slug} onClose={onClose} icon={<GiSpikedDragonHead size={22} />} title={data ? displayName(data) : 'Monstro'}>
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {data && <MonsterView e={data} d={data.data} />}
    </InfoDialog>
  )
}
