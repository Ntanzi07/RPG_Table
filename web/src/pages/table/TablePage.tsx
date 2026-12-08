import { useEffect, useState } from 'react'

import { useTable } from '../../api/hooks'
import { useTableSocket } from '../../api/socket'
import type { MapData, Token } from '../../api/types'
import { InviteCard } from '../../components/invite'
import { MapStage } from '../../components/map/MapStage'
import { FogLayer } from '../../components/map/FogLayer'
import { TokenLayer } from '../../components/map/TokenLayer'
import { turnOrder } from '../../components/map/turns'

// /mesa — tela do monitor da mesa. Sem menu, fundo preto, tela cheia.
// Só exibe: quem controla é o mestre. Fica atualizada pelo WebSocket
// (Parte 10): o servidor avisa na hora, ninguém fica perguntando.
export function TablePage() {
  const { status, ghosts } = useTableSocket('mesa')
  const { data } = useTable('mesa')
  const map = data?.map
  // Tecla Q no teclado do notebook: mostra/esconde o QR por cima do mapa
  // (alguém chegou atrasado no meio da sessão).
  const [qr, setQr] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'q') setQr((v) => !v) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="table-screen" onDoubleClick={() => document.documentElement.requestFullscreen?.()}>
      {data?.scene ? (
        // cenário do Mundo: só a ilustração (banner do lugar), sem grid, tokens nem título
        <img className="scene-image" src={data.scene.imageUrl} alt={data.scene.title} />
      ) : map?.kind === 'scene' ? (
        // imagem do lugar: inteira, sem grid/tokens/névoa — fundo para o roleplay
        <img className="scene-image" src={map.imageUrl} alt={map.name} />
      ) : map ? (
        <MapStage className="map-box full" imageUrl={map.imageUrl} width={map.width} height={map.height}
          grid={grid(map)}
          view={map.view.zoom ? (map.view as { cx: number; cy: number; zoom: number }) : null}>
          {map.fogEnabled && <FogLayer fog={map.fog} grid={grid(map)} width={map.width} height={map.height} mode="table" />}
          <TokenLayer tokens={data?.tokens ?? []} grid={grid(map)} feetPerCell={map.feetPerCell}
            diagonal={map.diagonal} ghosts={ghosts} turnId={map.turnTokenId} />
        </MapStage>
      ) : <Idle />}
      {map && map.kind === 'battle' && map.combatRound > 0 && <TurnStrip map={map} tokens={data?.tokens ?? []} />}
      {(map || data?.scene) && qr && <div className="qr-overlay"><InviteCard size={220} dark /></div>}
      {status !== 'online' && (
        <div className="conn-badge" role="status">
          {status === 'connecting' ? 'conectando…' : 'sem conexão com o servidor — tentando de novo…'}
        </div>
      )}
    </div>
  )
}

const grid = (m: MapData) => ({ size: m.gridSize, offsetX: m.gridOffsetX, offsetY: m.gridOffsetY, show: m.showGrid })

// Ordem do combate para todos verem. Só quem a mesa enxerga: oculto e na névoa nem chegam aqui.
function TurnStrip({ map, tokens }: { map: MapData; tokens: Token[] }) {
  return (
    <div className="turn-strip">
      <span className="label">Rodada {map.combatRound}</span>
      <ol>
        {turnOrder(tokens).map((t) => (
          <li key={t.id} className={`${t.id === map.turnTokenId ? 'now' : ''} ${t.down ? 'down' : ''}`} aria-current={t.id === map.turnTokenId ? 'step' : undefined}>{t.label}</li>
        ))}
      </ol>
    </div>
  )
}

function Idle() {
  return (
    <div className="table-idle">
      <h1>🎲 RPG Table</h1>
      <p>Aguardando o mestre escolher um mapa…</p>
      <InviteCard size={300} dark />
      <small className="muted">duplo clique = tela cheia · Q = QR code por cima do mapa</small>
    </div>
  )
}
