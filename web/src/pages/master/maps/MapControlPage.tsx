import { useState } from 'react'
import { useParams } from 'react-router'
import { useFogActions, useMap, useMapActions, useMaps, useTokenActions } from '../../../api/hooks'
import { useTableSocket, type OnlineUser } from '../../../api/socket'
import type { FogRect, MapDetail, MapSettings } from '../../../api/types'
import { ErrorBox, Field, Loading, Page } from '../../../components/common'
import { FogLayer } from '../../../components/map/FogLayer'
import { anyRevealed, cellAt, revealedSet } from '../../../components/map/geometry'
import { MapStage } from '../../../components/map/MapStage'
import { TokenLayer } from '../../../components/map/TokenLayer'
import type { View } from '../../../components/map/view'
import { FogPanel, type FogTool } from './FogPanel'
import { TokenPanel } from './TokenPanel'

// /mestre/mapas/:id — o mestre ajusta o grid, navega, define a câmera da mesa
// mexe nos tokens (Parte 11) e na névoa (Parte 12).
export function MapControlPage() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useMap(id)
  if (isLoading) return <Loading />
  if (!data) return <ErrorBox error={error} />
  return <MapControl key={data.id} m={data} />
}

function MapControl({ m }: { m: MapDetail }) {
  const actions = useMapActions()
  const { data: list } = useMaps()
  const active = list?.find((x) => x.id === m.id)?.active
  const [s, setS] = useState<MapSettings>({
    name: m.name, gridSize: m.gridSize, gridOffsetX: m.gridOffsetX, gridOffsetY: m.gridOffsetY,
    showGrid: m.showGrid, feetPerCell: m.feetPerCell, diagonal: m.diagonal,
  })
  const set = <K extends keyof MapSettings>(k: K, v: MapSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const [view, setView] = useState<View | null>(null) // null = caber na tela
  const [aligning, setAligning] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [limitMove, setLimitMove] = useState(true) // arraste para no deslocamento (Alt solta)
  const tokenActions = useTokenActions(m.id)
  const selected = m.tokens.find((t) => t.id === selectedId) ?? null
  // névoa: ferramenta de retângulo + "prévia da mesa"
  const fogAction = useFogActions(m.id)
  const [fogTool, setFogTool] = useState<FogTool>(null)
  const [fogDrag, setFogDrag] = useState<FogRect | null>(null)
  const [asTable, setAsTable] = useState(false)
  // "Mesa segue minha visão": cada arraste/zoom vai pelo WebSocket na hora.
  const sock = useTableSocket('controle')
  const [follow, setFollow] = useState(false)
  const live = follow && !!active && sock.status === 'online'
  const fullView = { cx: m.width / 2, cy: m.height / 2, zoom: 0 }

  function changeView(v: View) {
    setView(v)
    if (live) sock.sendView(m.id, v)
  }
  function toggleFollow() {
    if (!follow && active) sock.sendView(m.id, view ?? fullView) // já alinha a mesa ao ligar
    setFollow(!follow)
  }
  const dirty = JSON.stringify(s) !== JSON.stringify({
    name: m.name, gridSize: m.gridSize, gridOffsetX: m.gridOffsetX, gridOffsetY: m.gridOffsetY,
    showGrid: m.showGrid, feetPerCell: m.feetPerCell, diagonal: m.diagonal,
  })

  // "Alinhar": o mestre clica num cruzamento do grid DESENHADO na imagem;
  // o deslocamento vira o resto da divisão da posição pelo tamanho do quadrado.
  function mapClick(p: { x: number; y: number }) {
    if (!aligning) return setSelectedId(null) // clicar no chão tira a seleção
    set('gridOffsetX', round(mod(p.x, s.gridSize)))
    set('gridOffsetY', round(mod(p.y, s.gridSize)))
    setAligning(false)
  }

  const grid = { size: s.gridSize, offsetX: s.gridOffsetX, offsetY: s.gridOffsetY, show: s.showGrid }
  // Token novo nasce no centro do que o mestre está vendo.
  const center = view ?? fullView
  const place = cellAt(grid, { x: center.cx, y: center.cy })

  // Ferramenta da névoa: aperta num quadrado, arrasta, solta → um pedido só.
  const fogToolHandlers = fogTool ? {
    onDown: (p: { x: number; y: number }) => {
      const c = cellAt(grid, p)
      setFogDrag({ c1: c.col, r1: c.row, c2: c.col, r2: c.row })
    },
    onMove: (p: { x: number; y: number }) => {
      if (!fogDrag) return
      const c = cellAt(grid, p)
      if (c.col !== fogDrag.c2 || c.row !== fogDrag.r2) setFogDrag({ ...fogDrag, c2: c.col, r2: c.row })
    },
    onUp: () => {
      if (fogDrag) fogAction.mutate({ op: fogTool, rect: fogDrag })
      setFogDrag(null)
    },
  } : null

  // "Prévia da mesa": o mestre vê só o que os jogadores veem (mesma regra do servidor).
  const fogOn = m.fogEnabled
  const revealed = revealedSet(m.fog)
  const shownTokens = asTable && fogOn
    ? m.tokens.filter((t) => !t.hidden && anyRevealed(revealed, t, t.size))
    : m.tokens

  const cols = Math.floor((m.width - s.gridOffsetX) / s.gridSize)
  const rows = Math.floor((m.height - s.gridOffsetY) / s.gridSize)

  return (
    <Page title={m.name} actions={active ? <span className="badge">na mesa</span> : null}>
      <div className="editor map-editor">
        <MapStage className={`map-box big ${aligning ? 'aligning' : ''}`} imageUrl={m.imageUrl} width={m.width} height={m.height}
          grid={grid} view={view} interactive onViewChange={changeView} onMapClick={mapClick} tool={fogToolHandlers}>
          {fogOn && <FogLayer fog={m.fog} grid={grid} width={m.width} height={m.height}
            mode={asTable ? 'table' : 'master'} preview={fogDrag && fogTool ? { rect: fogDrag, reveal: fogTool === 'reveal' } : null} />}
          <TokenLayer tokens={shownTokens} grid={grid} feetPerCell={s.feetPerCell} diagonal={s.diagonal}
            editable={!fogTool} limit={limitMove} selectedId={selectedId} onSelect={(t) => setSelectedId(t.id)}
            onMove={(t, to) => tokenActions.update.mutate({ id: t.id, patch: to })}
            onDragCell={(t, to) => active && sock.sendDrag(t.id, to)} />
        </MapStage>

        <aside className="editor-preview">
          <TokenPanel mapId={m.id} tokens={m.tokens} selected={selected} onSelect={setSelectedId} place={place}
            limit={limitMove} onLimit={setLimitMove} />
          <FogPanel enabled={fogOn} revealedCells={revealed.size} tool={fogTool}
            onTool={(t) => { setFogTool(t); setAligning(false) }} asTable={asTable} onAsTable={setAsTable} action={fogAction} />
          <fieldset>
            <legend>Grid</legend>
            <Field label={`Quadrado: ${s.gridSize}px`} hint="ajuste até as linhas baterem com o desenho">
              <input type="range" min={20} max={200} step={0.5} value={s.gridSize} onChange={(e) => set('gridSize', Number(e.target.value))} />
            </Field>
            <div className="row compact">
              <Field label="Quadrado (px)"><input type="number" step={0.5} value={s.gridSize} onChange={(e) => set('gridSize', Number(e.target.value))} /></Field>
              <Field label="Desloc. X"><input type="number" step={0.5} value={s.gridOffsetX} onChange={(e) => set('gridOffsetX', Number(e.target.value))} /></Field>
              <Field label="Desloc. Y"><input type="number" step={0.5} value={s.gridOffsetY} onChange={(e) => set('gridOffsetY', Number(e.target.value))} /></Field>
            </div>
            <button type="button" className={aligning ? 'active' : ''} onClick={() => { setAligning(!aligning); setFogTool(null) }}>
              {aligning ? 'Clique num cruzamento do grid…' : '🎯 Alinhar pelo clique'}
            </button>
            <small className="muted">dica: dê zoom antes de clicar — fica mais preciso</small>
            <label className="inline"><input type="checkbox" checked={s.showGrid} onChange={(e) => set('showGrid', e.target.checked)} /> mostrar grid</label>
            <p className="muted">{cols} × {rows} quadrados</p>
          </fieldset>
          <fieldset>
            <legend>Distâncias</legend>
            <div className="row compact">
              <Field label="Pés por quadrado"><input type="number" min={1} value={s.feetPerCell} onChange={(e) => set('feetPerCell', Number(e.target.value))} /></Field>
              <Field label="Diagonal">
                <select value={s.diagonal} onChange={(e) => set('diagonal', e.target.value as '5e' | 'alt')}>
                  <option value="5e">padrão 5e (toda diagonal = 1)</option>
                  <option value="alt">alternada (5-10-5)</option>
                </select>
              </Field>
            </div>
          </fieldset>
          <Field label="Nome"><input value={s.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <button disabled={!dirty || actions.update.isPending} onClick={() => actions.update.mutate({ id: m.id, settings: s })}>
            {dirty ? 'Salvar ajustes' : 'Salvo'}
          </button>
          <ErrorBox error={actions.update.error} />

          <fieldset>
            <legend>Mesa</legend>
            {!active && <button onClick={() => actions.setActive.mutate(m.id)}>Mostrar este mapa na mesa</button>}
            <label className="inline" title={active ? '' : 'coloque este mapa na mesa primeiro'}>
              <input type="checkbox" checked={follow} disabled={!active} onChange={toggleFollow} />
              📡 mesa segue minha visão (ao vivo)
            </label>
            {!follow && (
              <button disabled={!view || !active} onClick={() => view && actions.setView.mutate({ id: m.id, view })}>
                📺 Enviar minha visão para a mesa
              </button>
            )}
            <button disabled={!active} onClick={() => {
              setView(null)
              actions.setView.mutate({ id: m.id, view: fullView })
            }} title="a mesa mostra o mapa inteiro">Mapa inteiro na mesa</button>
            <p className="muted">Arraste para mover, roda do mouse para zoom.</p>
            <Presence status={sock.status} online={sock.online} />
          </fieldset>
        </aside>
      </div>
    </Page>
  )
}

// Quem está conectado agora — útil para saber se o monitor da mesa está ligado.
function Presence({ status, online }: { status: string; online: OnlineUser[] }) {
  if (status !== 'online') return <p className="warn">⚠ sem conexão em tempo real — reconectando…</p>
  const tables = online.filter((u) => u.screen === 'mesa')
  return (
    <div className="presence">
      <p>{tables.length ? `📺 mesa conectada (${tables.length})` : '📺 nenhuma tela de mesa aberta'}</p>
      <ul>
        {online.map((u, i) => (
          <li key={u.userId + u.screen + i}>{u.username} <small className="muted">— {SCREEN[u.screen] ?? u.screen}</small></li>
        ))}
      </ul>
    </div>
  )
}
const SCREEN: Record<string, string> = { mesa: 'tela da mesa', controle: 'controle do mapa', app: 'app' }

const mod = (a: number, b: number) => ((a % b) + b) % b
const round = (n: number) => Math.round(n * 2) / 2
