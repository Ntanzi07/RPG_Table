import { MonitorOff, MonitorPlay, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { useMap, useMapActions, useTable } from '../../api/hooks'
import { useTableSocket } from '../../api/socket'
import { ErrorBox, Loading, Page } from '../../components/common'
import { GroupPanel } from './GroupPanel'
import { MapWorkspace } from './maps/MapWorkspace'
import { SessionShell, type PanelTab, type TabId } from './SessionShell'
import { TablePanel } from './TablePanel'

// /mestre — a sessão numa tela só (ADR 0043). O palco mostra o que está na mesa:
//  · mapa de batalha: com todas as ferramentas (MapWorkspace);
//  · cenário: a ilustração; mesa vazia: convite para escolher.
// Ao lado, as abas. Uma conexão só com a mesa (screen "jogo") alimenta tudo.
export function MasterPage() {
  const sock = useTableSocket('jogo')
  const table = useTable()
  const [tab, setTab] = useState<TabId>('grupo')
  const battle = table.data?.map?.kind === 'battle' ? table.data.map : null
  const tableTab: PanelTab = {
    id: 'mesa', label: 'Mesa', icon: MonitorPlay, content: <TablePanel status={sock.status} online={sock.online} />,
  }

  return (
    <Page title="Sessão" actions={
      <span className={`live-dot ${sock.status}`}>{sock.status === 'online' ? 'ao vivo' : sock.status === 'connecting' ? 'conectando…' : 'sem conexão'}</span>
    }>
      {battle
        ? <LiveMap key={battle.id} id={battle.id} sock={sock} tab={tab} onTab={setTab} tableTab={tableTab} />
        : <SessionShell tab={tab} onTab={setTab} stage={<Scene onPick={() => setTab('mesa')} />} tabs={[
            { id: 'grupo', label: 'Grupo', icon: UsersRound, content: <GroupPanel online={sock.online} /> },
            tableTab,
          ]} />}
    </Page>
  )
}

function LiveMap({ id, sock, tab, onTab, tableTab }: {
  id: string; sock: ReturnType<typeof useTableSocket>; tab: TabId; onTab: (t: TabId) => void; tableTab: PanelTab
}) {
  const { data, isLoading, error } = useMap(id)
  if (data) return <MapWorkspace m={data} active sock={sock} tab={tab} onTab={onTab} tableTab={tableTab} />
  return <SessionShell tab={tab} onTab={onTab} tabs={[tableTab]} stage={<>{isLoading && <Loading />}<ErrorBox error={error} /></>} />
}

// Palco sem mapa de batalha: o cenário que a mesa mostra, ou a mesa vazia.
function Scene({ onPick }: { onPick: () => void }) {
  const { data, isLoading, error } = useTable()
  const { setActive } = useMapActions()
  const scene = data?.scene ? { name: data.scene.title, imageUrl: data.scene.imageUrl } : data?.map
  if (isLoading) return <Loading />
  if (error) return <ErrorBox error={error} />
  if (!scene) {
    return (
      <div className="stage-empty">
        <h2>A mesa está vazia</h2>
        <p className="muted">Escolha um cenário para o roleplay ou um mapa para a batalha.</p>
        <button type="button" className="primary" onClick={onPick}>Escolher o que mostrar</button>
      </div>
    )
  }
  return (
    <>
      <div className="stage-bar">
        <strong className="stage-name">{scene.name}</strong>
        <span className="badge">cenário na mesa</span>
        <div className="stage-tools">
          <button type="button" className="ghost small-btn" disabled={setActive.isPending} onClick={() => setActive.mutate(null)}>
            <MonitorOff size={16} aria-hidden />Tirar da mesa
          </button>
        </div>
      </div>
      <ErrorBox error={setActive.error} />
      <div className="stage-map"><img className="stage-scene" src={scene.imageUrl} alt={scene.name} /></div>
    </>
  )
}
