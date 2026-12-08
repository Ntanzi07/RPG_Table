import { MonitorOff, MonitorPlay, NotebookPen, UsersRound } from 'lucide-react'
import { useEffect, useState, type ComponentProps } from 'react'
import { Navigate, useParams, useSearchParams } from 'react-router'
import { useMap, useMapActions, useTable } from '../../api/hooks'
import { useTableSocket } from '../../api/socket'
import { ErrorBox, Loading, Page } from '../../components/common'
import { GroupPanel } from './GroupPanel'
import { MapWorkspace } from './maps/MapWorkspace'
import { NotesPanel } from './NotesPanel'
import { SessionShell, type PanelTab, type TabId } from './SessionShell'
import { TablePanel } from './TablePanel'

// /mestre — a sessão numa tela só (ADR 0043). O palco mostra o que está na mesa:
//  · mapa de batalha: com todas as ferramentas (MapWorkspace);
//  · cenário: a ilustração; mesa vazia: convite para escolher.
// /mestre?mapa=id — bastidores (ADR 0048): o palco abre OUTRO mapa para montar, e a mesa
// continua como está. "Mostrar na mesa" troca, e o endereço volta a ser /mestre.
// Ao lado, as abas. Uma conexão só com a mesa (screen "jogo") alimenta tudo.
export function MasterPage() {
  const sock = useTableSocket('jogo')
  const table = useTable()
  const [tab, setTab] = useState<TabId>('grupo')
  const battle = table.data?.map?.kind === 'battle' ? table.data.map : null
  const [params, setParams] = useSearchParams()
  const asked = params.get('mapa')
  const backstage = asked && asked !== battle?.id ? asked : null
  const stageId = backstage ?? battle?.id ?? ''
  const prepare = (id: string | null) => setParams(id ? { mapa: id } : {}, { replace: true })
  useEffect(() => {
    if (asked && asked === battle?.id) setParams({}, { replace: true }) // já foi para a mesa
  }, [asked, battle?.id, setParams])
  const tableTab: PanelTab = {
    id: 'mesa', label: 'Mesa', icon: MonitorPlay,
    content: <TablePanel status={sock.status} online={sock.online} stageId={stageId} onPrepare={prepare} />,
  }
  const showing = table.data?.scene?.title ?? table.data?.map?.name ?? ''

  return (
    <Page title="Sessão" actions={
      <span className={`live-dot ${sock.status}`}>{sock.status === 'online' ? 'ao vivo' : sock.status === 'connecting' ? 'conectando…' : 'sem conexão'}</span>
    }>
      {stageId && table.data
        ? <StageMap key={stageId} id={stageId} active={!backstage} frozen={!!table.data.frozen} showing={showing}
            sock={sock} tab={tab} onTab={setTab} tableTab={tableTab} onBack={() => prepare(null)} onTakeOff={() => prepare(stageId)} />
        : <SessionShell tab={tab} onTab={setTab} stage={<Scene onPick={() => setTab('mesa')} />} tabs={[
            { id: 'grupo', label: 'Grupo', icon: UsersRound, content: <GroupPanel online={sock.online} /> },
            { id: 'notas', label: 'Notas', icon: NotebookPen, content: <NotesPanel sceneId={table.data?.scene?.id} /> },
            tableTab,
          ]} />}
    </Page>
  )
}

// Endereço antigo de preparar um mapa (favoritos).
export function OldMapLink() {
  return <Navigate to={`/mestre?mapa=${useParams().id}`} replace />
}

function StageMap({ id, ...rest }: { id: string } & Omit<ComponentProps<typeof MapWorkspace>, 'm'>) {
  const { data, isLoading, error } = useMap(id)
  if (data) return <MapWorkspace m={data} {...rest} />
  return (
    <SessionShell tab={rest.tab} onTab={rest.onTab} tabs={[rest.tableTab]} stage={
      <>
        {isLoading && <Loading />}
        <ErrorBox error={error} />
        {error && !rest.active && <button type="button" className="small-btn" onClick={rest.onBack}>Voltar ao que está na mesa</button>}
      </>
    } />
  )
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
