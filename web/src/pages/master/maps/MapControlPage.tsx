import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { useMap, useMaps } from '../../../api/hooks'
import { useTableSocket } from '../../../api/socket'
import { ErrorBox, Loading, Page } from '../../../components/common'
import type { TabId } from '../SessionShell'
import { MapWorkspace } from './MapWorkspace'

// /mestre/mapas/:id — preparar um mapa que ainda não está na mesa: as mesmas
// ferramentas da sessão. O mapa que já está na mesa se controla em /mestre.
export function MapControlPage() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useMap(id)
  const maps = useMaps()
  const sock = useTableSocket('controle')
  const [tab, setTab] = useState<TabId>('mapa')
  if (isLoading || maps.isLoading) return <Loading />
  if (!data) return <ErrorBox error={error} />
  if (maps.data?.find((x) => x.id === id)?.active) return <Navigate to="/mestre" replace />
  return (
    <Page title="Preparar mapa" back={{ to: '/mestre/mapas', label: 'Mapas' }}>
      <MapWorkspace key={data.id} m={data} active={false} sock={sock} tab={tab} onTab={setTab} />
    </Page>
  )
}
