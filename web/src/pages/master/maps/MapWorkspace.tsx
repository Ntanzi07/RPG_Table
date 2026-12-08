import {
  Eye, EyeOff, Grid3x3, Magnet, MonitorOff, MonitorUp, NotebookPen, Pause, Play, Radio, ScrollText, SkipForward, Skull, Swords, Trash2, UsersRound, X,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useCombatActions, useFogActions, useMapActions, useTokenActions } from '../../../api/hooks'
import type { useTableSocket } from '../../../api/socket'
import type { Cell, FogRect, MapDetail, MapSettings, Token, TokenSeed } from '../../../api/types'
import { ErrorBox } from '../../../components/common'
import { FogLayer } from '../../../components/map/FogLayer'
import { anyRevealed, cellAt, freeCells, revealedSet } from '../../../components/map/geometry'
import { MapStage } from '../../../components/map/MapStage'
import { TokenLayer } from '../../../components/map/TokenLayer'
import type { View } from '../../../components/map/view'
import { GroupPanel } from '../GroupPanel'
import { HeroDialog, type HeroPeek } from '../HeroDialog'
import { NotesPanel } from '../NotesPanel'
import { SessionShell, type PanelTab, type TabId } from '../SessionShell'
import { CombatPanel } from './CombatPanel'
import { CreaturesPanel } from './CreaturesPanel'
import { FogPanel, type FogTool } from './FogPanel'
import { GridPanel } from './GridPanel'
import { MonsterDialog } from './MonsterDialog'
import { HeroHP, MonsterHP } from './TokenHP'

// O mapa de batalha com todas as ferramentas do mestre (ADR 0043): pôr heróis,
// monstros e marcadores, mover, grade, névoa e câmera da mesa. Na sessão (/mestre) abre o
// mapa que está na mesa, ou outro nos bastidores (active = false; ADR 0048).

// O que está "na mão" esperando o clique no mapa. Monstro repete: cada clique põe mais um.
type Placing = { label: string; seeds: TokenSeed[]; repeat: boolean }

type Props = {
  m: MapDetail
  active: boolean // é o mapa que a mesa mostra agora
  frozen: boolean // na mesa, mas os jogadores continuam vendo como estava antes
  showing: string // nos bastidores: o que a mesa mostra enquanto isso ('' = nada)
  onBack: () => void // sair dos bastidores
  onTakeOff: () => void // saiu da mesa: continua no palco, nos bastidores
  sock: ReturnType<typeof useTableSocket>
  tab: TabId
  onTab: (t: TabId) => void
  tableTab: PanelTab
}

const settingsOf = (m: MapDetail): MapSettings => ({
  name: m.name, gridSize: m.gridSize, gridOffsetX: m.gridOffsetX, gridOffsetY: m.gridOffsetY,
  showGrid: m.showGrid, feetPerCell: m.feetPerCell, diagonal: m.diagonal,
})

export function MapWorkspace({ m, active, frozen, showing, onBack, onTakeOff, sock, tab, onTab, tableTab }: Props) {
  const actions = useMapActions()
  const tokenActions = useTokenActions(m.id)
  const fogAction = useFogActions(m.id)
  const combat = useCombatActions(m.id)
  const turn = m.tokens.find((t) => t.id === m.turnTokenId)
  const stage = useRef<HTMLDivElement>(null)

  const [s, setS] = useState<MapSettings>(() => settingsOf(m))
  const set = <K extends keyof MapSettings>(k: K, v: MapSettings[K]) => setS((p) => ({ ...p, [k]: v }))
  const dirty = JSON.stringify(s) !== JSON.stringify(settingsOf(m))
  const [view, setView] = useState<View>({ cx: m.width / 2, cy: m.height / 2, zoom: 0 }) // zoom 0 = caber na tela
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = m.tokens.find((t) => t.id === selectedId) ?? null
  const [limitMove, setLimitMove] = useState(true) // arraste para no deslocamento (Alt solta)
  const [asTable, setAsTable] = useState(false) // ver só o que os jogadores veem
  const [sheet, setSheet] = useState<string | null>(null)
  const [peek, setPeek] = useState<HeroPeek | null>(null)

  // Ferramentas do mapa: uma de cada vez.
  const [placing, setPlacing] = useState<Placing | null>(null)
  const [enterHidden, setEnterHidden] = useState(false)
  const [aligning, setAligning] = useState(false)
  const [fogTool, setFogTool] = useState<FogTool>(null)
  const [fogDrag, setFogDrag] = useState<FogRect | null>(null)
  function dropTools() {
    setPlacing(null)
    setAligning(false)
    setFogTool(null)
    setFogDrag(null)
  }
  const armed = !!placing || aligning || !!fogTool
  useEffect(() => {
    if (!armed) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dropTools() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [armed])

  function changeTab(t: TabId) {
    if (t !== tab) dropTools()
    onTab(t)
  }

  // "Mesa me segue": cada arraste/zoom vai pelo WebSocket na hora.
  const [follow, setFollow] = useState(false)
  const live = follow && active && sock.status === 'online'
  function changeView(v: View) {
    setView(v)
    if (live) sock.sendView(m.id, v)
  }
  function toggleFollow() {
    if (!follow) sock.sendView(m.id, view) // já alinha a mesa ao ligar
    setFollow(!follow)
  }

  const grid = { size: s.gridSize, offsetX: s.gridOffsetX, offsetY: s.gridOffsetY, show: s.showGrid }
  const cols = Math.floor((m.width - s.gridOffsetX) / s.gridSize)
  const rows = Math.floor((m.height - s.gridOffsetY) / s.gridSize)
  const inside = (c: Cell) => c.col >= 0 && c.row >= 0 && c.col < cols && c.row < rows

  // ---------- pôr no mapa ----------
  function pickUp(p: Placing) {
    dropTools()
    tokenActions.create.reset()
    setSelectedId(null)
    setAsTable(false)
    setPlacing(p)
    stage.current?.scrollIntoView({ block: 'nearest' }) // no celular o mapa está acima do painel
  }
  // Um só: exatamente no quadrado clicado. Vários: nos quadrados livres em volta dele.
  async function putDown(at: Cell, exact: boolean) {
    if (!placing || tokenActions.create.isPending) return
    const { seeds, repeat } = placing
    const cells = exact && seeds.length === 1 ? [at] : freeCells(m.tokens, at, seeds.length, cols, rows)
    if (!repeat) setPlacing(null)
    try {
      for (const [i, seed] of seeds.entries()) await tokenActions.create.mutateAsync({ ...seed, ...(cells[i] ?? at), hidden: enterHidden })
    } catch { /* o erro aparece acima do mapa (tokenActions.create.error) */ }
  }

  function mapClick(p: { x: number; y: number }) {
    if (placing) {
      const c = cellAt(grid, p)
      if (inside(c)) void putDown(c, true)
      return
    }
    if (aligning) {
      // o mestre clicou num cruzamento da grade DESENHADA na imagem: o desvio
      // é o resto da divisão da posição pelo tamanho do quadrado
      set('gridOffsetX', round(mod(p.x, s.gridSize)))
      set('gridOffsetY', round(mod(p.y, s.gridSize)))
      return setAligning(false)
    }
    setSelectedId(null) // clicar no chão tira a seleção
  }

  // Escolheu na lista: seleciona e centra. Com a mesa seguindo a visão não centra,
  // para a TV não ir até um monstro oculto.
  function focusToken(t: Token) {
    dropTools()
    setSelectedId(t.id)
    if (!live && view.zoom) setView({ ...view, cx: grid.offsetX + (t.col + t.size / 2) * grid.size, cy: grid.offsetY + (t.row + t.size / 2) * grid.size })
  }
  function pickOnMap(t: Token) {
    setSelectedId(t.id)
    if (t.kind === 'character' && tab !== 'combate') changeTab('grupo') // o cartão dele aparece ao lado
  }

  // ---------- névoa: aperta num quadrado, arrasta, solta → um pedido só ----------
  const fogHandlers = fogTool ? {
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
  const revealed = revealedSet(m.fog)
  const shownTokens = asTable
    ? m.tokens.filter((t) => !t.hidden && (!m.fogEnabled || anyRevealed(revealed, t, t.size)))
    : m.tokens

  // Pôr na mesa leva junto o ajuste de grade que ainda não foi salvo.
  async function showOnTable() {
    try {
      if (dirty) await actions.update.mutateAsync({ id: m.id, settings: s })
      await actions.setActive.mutateAsync(m.id)
    } catch { /* o erro aparece acima do mapa */ }
  }

  async function takeOff() {
    try {
      await actions.setActive.mutateAsync(null)
      onTakeOff()
    } catch { /* o erro aparece acima do mapa */ }
  }

  const tabs: PanelTab[] = [
    {
      id: 'grupo', label: 'Grupo', icon: UsersRound,
      content: <GroupPanel online={sock.online} map={{
        tokens: m.tokens, selected, onFocus: focusToken,
        onPlace: (heroes) => pickUp({
          label: heroes.length > 1 ? `o grupo (${heroes.length})` : heroes[0].name, repeat: false,
          seeds: heroes.map((h) => ({ kind: 'character', characterId: h.id })),
        }),
      }} />,
    },
    {
      id: 'criaturas', label: 'Criaturas', icon: Skull,
      content: <CreaturesPanel tokens={m.tokens} selectedId={selectedId} actions={tokenActions} onFocus={focusToken} onSheet={setSheet}
        onPlace={(label, seed) => pickUp({ label, seeds: [seed], repeat: seed.kind === 'monster' })} />,
    },
    {
      id: 'combate', label: 'Combate', icon: Swords,
      content: <CombatPanel m={m} selectedId={selectedId} combat={combat} actions={tokenActions} onFocus={focusToken} />,
    },
    {
      id: 'mapa', label: 'Mapa', icon: Grid3x3,
      content: <>
        <section className="panel-section">
          <h3 className="label">Névoa</h3>
          <FogPanel enabled={m.fogEnabled} revealedCells={revealed.size} tool={fogTool} action={fogAction}
            onTool={(t) => { dropTools(); setFogTool(t) }} />
        </section>
        <section className="panel-section">
          <h3 className="label">Grade</h3>
          <GridPanel s={s} set={set} cols={cols} rows={rows} aligning={aligning}
        onAlign={() => { dropTools(); setAligning(!aligning) }}
        dirty={dirty} saving={actions.update.isPending} error={actions.update.error}
        onSave={() => actions.update.mutate({ id: m.id, settings: s })} onUndo={() => setS(settingsOf(m))} />
        </section>
      </>,
    },
    { id: 'notas', label: 'Notas', icon: NotebookPen, content: <NotesPanel mapId={m.id} /> },
    tableTab,
  ]
  const error = tokenActions.create.error ?? tokenActions.update.error ?? tokenActions.remove.error
    ?? actions.setView.error ?? actions.setActive.error ?? actions.setFrozen.error

  return (
    <>
      <SessionShell tabs={tabs} tab={tab} onTab={changeTab} stage={
        <>
          <div className="stage-bar">
            <strong className="stage-name">{m.name}</strong>
            <span className="badge">{!active ? 'só você vê' : frozen ? 'mesa congelada' : 'na mesa'}</span>
            <div className="stage-tools">
              <Toggle on={limitMove} onClick={() => setLimitMove(!limitMove)} title="O arraste para no deslocamento do token. Segure Alt para soltar só daquela vez.">
                <Magnet size={16} aria-hidden />Limitar passo
              </Toggle>
              <Toggle on={asTable} onClick={() => { dropTools(); setAsTable(!asTable) }} title="Mostra só o que os jogadores veem">
                <Eye size={16} aria-hidden />Ver como a mesa
              </Toggle>
              {active ? (
                <>
                  {!frozen && (
                    <button type="button" className="small-btn" disabled={actions.setFrozen.isPending} title="Os jogadores continuam vendo o mapa como está agora, e você monta sem eles verem"
                      onClick={() => actions.setFrozen.mutate(true)}><Pause size={16} aria-hidden />Congelar mesa</button>
                  )}
                  <Toggle on={follow} onClick={toggleFollow} title="A tela da mesa acompanha o seu zoom e arraste, ao vivo">
                    <Radio size={16} aria-hidden />Mesa me segue
                  </Toggle>
                  <button type="button" className="small-btn" disabled={follow || actions.setView.isPending} title="A tela da mesa mostra a parte do mapa que você está vendo"
                    onClick={() => actions.setView.mutate({ id: m.id, view })}><MonitorUp size={16} aria-hidden />Enviar visão</button>
                  <button type="button" className="ghost small-btn" disabled={actions.setActive.isPending} onClick={takeOff}>
                    <MonitorOff size={16} aria-hidden />Tirar da mesa
                  </button>
                </>
              ) : (
                <button type="button" className="primary small-btn" disabled={actions.setActive.isPending || actions.update.isPending} onClick={showOnTable}>
                  <MonitorUp size={16} aria-hidden />Mostrar na mesa
                </button>
              )}
            </div>
          </div>
          {!active && (
            <div className="stage-note" role="status">
              <EyeOff size={16} aria-hidden />
              <span><strong>Bastidores.</strong> {showing ? <>A mesa continua em <strong>{showing}</strong>.</> : 'A mesa está vazia.'}</span>
              <button type="button" className="ghost small-btn" onClick={onBack}>{showing ? 'Voltar ao que está na mesa' : 'Fechar o mapa'}</button>
            </div>
          )}
          {active && frozen && (
            <div className="stage-note" role="status">
              <Pause size={16} aria-hidden />
              <span><strong>Mesa congelada.</strong> Eles veem o mapa como estava; o que você fizer agora só aparece ao soltar.</span>
              <button type="button" className="primary small-btn" disabled={actions.setFrozen.isPending} onClick={() => actions.setFrozen.mutate(false)}><Play size={16} aria-hidden />Soltar a mesa</button>
            </div>
          )}
          <ErrorBox error={error} />
          <div className="stage-map" ref={stage}>
            <MapStage className={`map-box ${placing || aligning ? 'aiming' : ''}`} imageUrl={m.imageUrl} width={m.width} height={m.height}
              grid={grid} view={view} interactive onViewChange={changeView} onMapClick={mapClick} tool={fogHandlers}>
              {m.fogEnabled && <FogLayer fog={m.fog} grid={grid} width={m.width} height={m.height}
                mode={asTable ? 'table' : 'master'} preview={fogDrag && fogTool ? { rect: fogDrag, reveal: fogTool === 'reveal' } : null} />}
              <TokenLayer tokens={shownTokens} grid={grid} feetPerCell={s.feetPerCell} diagonal={s.diagonal}
                editable inert={armed} limit={limitMove} selectedId={selectedId} turnId={m.turnTokenId} onSelect={pickOnMap}
                onMove={(t, to) => tokenActions.update.mutate({ id: t.id, patch: to })}
                onDragCell={(t, to) => active && sock.sendDrag(t.id, to)} />
            </MapStage>
            {m.combatRound > 0 && (
              <div className="stage-turn">
                <span><span className="muted">Rodada {m.combatRound} ·</span> <strong>{turn?.label ?? 'ninguém na vez'}</strong></span>
                <button type="button" className="small-btn" disabled={combat.isPending} onClick={() => combat.mutate({ op: 'next' })}><SkipForward size={16} aria-hidden />Próximo</button>
              </div>
            )}
            {placing && (
              <div className="stage-float" role="status">
                <span>Clique no mapa para pôr <strong>{placing.label}</strong>{placing.repeat && <small className="muted"> · cada clique põe mais um</small>}</span>
                <label className="check"><input type="checkbox" checked={enterHidden} onChange={(e) => setEnterHidden(e.target.checked)} />oculto da mesa</label>
                <button type="button" className="small-btn" onClick={() => putDown(cellAt(grid, { x: view.cx, y: view.cy }), false)}>Pôr no centro</button>
                <button type="button" className="ghost small-btn" onClick={() => setPlacing(null)}>{placing.repeat ? 'Pronto' : 'Cancelar'}</button>
              </div>
            )}
            {!armed && selected && (
              <SelectedBar key={selected.id} t={selected} actions={tokenActions} onSheet={setSheet} onHero={setPeek} onClose={() => setSelectedId(null)} />
            )}
          </div>
        </>
      } />
      <HeroDialog peek={peek} onClose={() => setPeek(null)} />
      <MonsterDialog slug={sheet} onClose={() => setSheet(null)} />
    </>
  )
}

function Toggle({ on, onClick, title, children }: { on: boolean; onClick: () => void; title: string; children: ReactNode }) {
  return <button type="button" className={`small-btn ${on ? 'active' : ''}`} aria-pressed={on} title={title} onClick={onClick}>{children}</button>
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="ghost icon" aria-label={label} title={label} onClick={onClick}>{children}</button>
}

// Barra do token selecionado, em cima do mapa.
function SelectedBar({ t, actions, onSheet, onHero, onClose }: {
  t: Token; actions: ReturnType<typeof useTokenActions>; onSheet: (slug: string) => void; onHero: (p: HeroPeek) => void; onClose: () => void
}) {
  const [label, setLabel] = useState(t.label)
  const patch = (p: Parameters<typeof actions.update.mutate>[0]['patch']) => actions.update.mutate({ id: t.id, patch: p })
  function rename() {
    const v = label.trim()
    if (!v) setLabel(t.label)
    else if (v !== t.label) patch({ label: v })
  }
  return (
    <div className="stage-float" role="group" aria-label={`Token ${t.label}`}>
      {t.kind === 'character' ? <strong>{t.label}</strong> : (
        <input className="stage-rename" aria-label="Nome do token" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)}
          onBlur={rename} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      )}
      {t.kind === 'monster' && <MonsterHP t={t} actions={actions} />}
      {t.kind === 'character' && <HeroHP t={t} />}
      {!!t.speed && <small className="muted">{t.speed} pés</small>}
      <span className="stepper" title="Lado em quadrados: 1 Médio, 2 Grande, 3 Enorme, 4 Colossal">
        <button type="button" aria-label="Diminuir o token" disabled={t.size <= 1} onClick={() => patch({ size: t.size - 1 })}>−</button>
        <span className="num">{t.size}×{t.size}</span>
        <button type="button" aria-label="Aumentar o token" disabled={t.size >= 4} onClick={() => patch({ size: t.size + 1 })}>+</button>
      </span>
      <IconButton label={t.hidden ? 'Mostrar na mesa' : 'Ocultar da mesa'} onClick={() => patch({ hidden: !t.hidden })}>
        {t.hidden ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
      </IconButton>
      {t.kind === 'character' && <IconButton label="Ver a ficha" onClick={() => onHero({ id: t.characterId!, name: t.label, tab: 'Combate' })}><ScrollText size={16} aria-hidden /></IconButton>}
      {t.kind === 'monster' && <IconButton label="Ver a ficha" onClick={() => onSheet(t.monsterSlug!)}><ScrollText size={16} aria-hidden /></IconButton>}
      <IconButton label="Tirar do mapa" onClick={() => { actions.remove.mutate(t.id); onClose() }}><Trash2 size={16} aria-hidden /></IconButton>
      <IconButton label="Fechar" onClick={onClose}><X size={16} aria-hidden /></IconButton>
    </div>
  )
}

const mod = (a: number, b: number) => ((a % b) + b) % b
const round = (n: number) => Math.round(n * 2) / 2
