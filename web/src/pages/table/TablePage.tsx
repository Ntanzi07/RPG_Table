import { useEffect, useState } from 'react'

import { useTable } from '../../api/hooks'
import { useTableSocket } from '../../api/socket'
import type { MapData } from '../../api/types'
import { InviteCard } from '../../components/invite'
import { MapStage } from '../../components/map/MapStage'
import { FogLayer } from '../../components/map/FogLayer'
import { TokenLayer } from '../../components/map/TokenLayer'

// /mesa — tela do monitor da mesa. Sem menu, fundo preto, tela cheia.
// Só exibe: quem controla é o mestre. Fica atualizada pelo WebSocket
// (Parte 10): o servidor avisa na hora, ninguém fica perguntando.
export function TablePage() {
  const { status, ghosts } = useTableSocket('mesa')
  const { data } = useTable()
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
            diagonal={map.diagonal} ghosts={ghosts} />
        </MapStage>
      ) : <Idle />}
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
