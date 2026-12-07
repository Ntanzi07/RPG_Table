import {
  BookOpen, Castle, Image as ImageIcon, Map as MapIcon, MonitorOff, MonitorUp, Moon, Settings2, Sunrise, Users,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { useGame, useMapActions, useMaps, useScenes, useTable } from '../../api/hooks'
import { useTableSocket, type OnlineUser } from '../../api/socket'
import type { ImageFocus } from '../../api/types'
import { ErrorBox, Loading, Page } from '../../components/common'
import { FocusImage } from '../../components/FocusImage'
import { HeroCard } from './HeroCard'

// /mestre — painel da sessão: tudo o que o mestre mexe durante o jogo numa tela só.
//  · o que está na mesa (cenário de roleplay ou mapa de batalha) e trocar com um clique;
//  · os heróis da campanha ativa: PV, condições, descanso (um ou o grupo), subir de nível;
//  · quem está conectado (e em que tela).
// Tudo ao vivo pelo WebSocket da mesa (screen "jogo"): presença, heróis e mesa.
export function MasterPage() {
  const game = useGame()
  const sock = useTableSocket('jogo')
  const heroes = game.data?.heroes ?? []
  const [busy, setBusy] = useState(false)
  const [partyError, setPartyError] = useState<unknown>(null)
  // dono conectado = alguém online com o mesmo nome do dono da ficha (o mestre também pode ter herói)
  const onlineNames = new Set(sock.online.map((u) => u.username))

  // Descanso do grupo: um PATCH por herói (cada um com a regra do servidor).
  async function partyRest(rest: 'short' | 'long') {
    setBusy(true)
    setPartyError(null)
    try {
      for (const h of heroes) await api.patch(`/api/characters/${h.id}/session`, { rest })
      await game.refetch()
    } catch (e) {
      setPartyError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page title="Sessão" actions={
      <span className={`live-dot ${sock.status}`}>{sock.status === 'online' ? 'ao vivo' : sock.status === 'connecting' ? 'conectando…' : 'sem conexão'}</span>
    }>
      <div className="session-dash">
        <section className="dash-heroes" aria-labelledby="dash-heroes-h">
          <header className="dash-head">
            <div>
              <span className="label">Campanha ativa</span>
              <h2 id="dash-heroes-h">{game.data?.campaign.name ?? '…'}</h2>
            </div>
            {heroes.length > 0 && (
              <div className="dash-actions">
                <button type="button" disabled={busy}
                  onClick={() => confirm('Descanso curto para o grupo: bruxos recuperam os espaços de magia. Os dados de vida cada jogador gasta na própria ficha. Confirmar?') && partyRest('short')}>
                  <Sunrise size={16} aria-hidden />Descanso curto
                </button>
                <button type="button" disabled={busy}
                  onClick={() => confirm('Descanso longo para TODOS os heróis da campanha?') && partyRest('long')}>
                  <Moon size={16} aria-hidden />Descanso longo
                </button>
              </div>
            )}
          </header>
          {game.isLoading && <Loading />}
          <ErrorBox error={game.error ?? partyError} />
          {game.data && heroes.length === 0 && (
            <p className="muted">Nenhum herói nesta campanha. Em cada ficha, escolha a campanha em "Campanha".</p>
          )}
          <div className="hero-grid">
            {heroes.map((h) => (
              <HeroCard key={h.id} h={h} conditions={game.data!.conditions} online={onlineNames.has(h.ownerName)} />
            ))}
          </div>
        </section>

        <aside className="dash-side">
          <TablePicker campaignId={game.data?.campaign.id} />
          <OnlinePanel status={sock.status} online={sock.online} />
          <nav className="card dash-links" aria-label="Atalhos do mestre">
            <h3 className="label">Preparar</h3>
            {game.data && <Link to={`/campanhas/${game.data.campaign.id}`}><Castle size={16} aria-hidden />Mundo da campanha</Link>}
            <Link to="/mestre/mapas"><MapIcon size={16} aria-hidden />Mapas e cenários</Link>
            <Link to="/mestre/conteudo"><BookOpen size={16} aria-hidden />Conteúdo da mesa</Link>
            <Link to="/campanhas"><Settings2 size={16} aria-hidden />Trocar de campanha</Link>
          </nav>
        </aside>
      </div>
    </Page>
  )
}

// O que a tela da mesa mostra agora + trocar com um clique.
//  · Cenários: os LUGARES da campanha que têm imagem (o banner da entrada no Mundo) — a mesa
//    mostra só a ilustração, para o roleplay. Imagens enviadas como "imagem do lugar" vêm depois.
//  · Batalha: os mapas de mesa (grid, tokens, névoa) — "Controlar" abre o controle completo.
function TablePicker({ campaignId }: { campaignId?: string }) {
  const maps = useMaps()
  const scenes = useScenes()
  const table = useTable()
  const { setActive, setScene } = useMapActions()
  const [tab, setTab] = useState<'scene' | 'battle'>('scene')
  const map = table.data?.map
  const scene = table.data?.scene
  const busy = setActive.isPending || setScene.isPending
  const battles = (maps.data ?? []).filter((m) => m.kind === 'battle')
  const uploaded = (maps.data ?? []).filter((m) => m.kind === 'scene')
  const thumbs: Thumb[] = tab === 'battle'
    ? battles.map((m) => ({ id: m.id, name: m.name, imageUrl: m.imageUrl, active: m.active, show: () => setActive.mutate(m.id) }))
    : [
        ...(scenes.data ?? []).map((e) => ({
          id: e.id, name: e.title, imageUrl: e.imageUrl, focus: e.focus, active: e.active, secret: !e.revealed, show: () => setScene.mutate(e.id),
        })),
        ...uploaded.map((m) => ({ id: m.id, name: m.name, imageUrl: m.imageUrl, active: m.active, show: () => setActive.mutate(m.id) })),
      ]
  const loading = tab === 'battle' ? maps.isLoading : scenes.isLoading

  return (
    <section className="card dash-table" aria-label="Na mesa">
      <h3 className="label">Na mesa agora</h3>
      {map || scene ? (
        <div className="dash-now">
          <img src={(scene ?? map)!.imageUrl} alt="" />
          <div>
            <strong>{scene ? scene.title : map!.name}</strong>
            <small className="muted">{scene || map?.kind === 'scene' ? 'cenário' : 'mapa de batalha'}</small>
          </div>
          <div className="dash-now-actions">
            {map?.kind === 'battle' && <Link className="button small-btn" to={`/mestre/mapas/${map.id}`}>Controlar</Link>}
            <button type="button" className="ghost small-btn" disabled={busy} onClick={() => setActive.mutate(null)}>
              <MonitorOff size={14} aria-hidden />Limpar
            </button>
          </div>
        </div>
      ) : <p className="muted">A mesa está vazia.</p>}

      <div className="chips" role="tablist" aria-label="Tipo">
        <button type="button" role="tab" aria-selected={tab === 'scene'} className={tab === 'scene' ? 'active' : ''} onClick={() => setTab('scene')}>
          <ImageIcon size={14} aria-hidden />Cenários
        </button>
        <button type="button" role="tab" aria-selected={tab === 'battle'} className={tab === 'battle' ? 'active' : ''} onClick={() => setTab('battle')}>
          <MapIcon size={14} aria-hidden />Batalha
        </button>
      </div>
      {loading && <Loading />}
      {!loading && thumbs.length === 0 && (tab === 'scene' ? (
        <p className="muted">Nenhum lugar com imagem. Em {campaignId ? <Link to={`/campanhas/${campaignId}/lugares`}>Lugares</Link> : 'Lugares'}, edite um lugar e envie a imagem (vira o banner e o cenário).</p>
      ) : (
        <p className="muted">Nenhum mapa de batalha. <Link to="/mestre/mapas">Enviar</Link></p>
      ))}
      <ul className="dash-maps">
        {thumbs.map((t) => <MapThumb key={t.id} t={t} busy={busy} />)}
      </ul>
      <ErrorBox error={setActive.error ?? setScene.error} />
    </section>
  )
}

type Thumb = { id: string; name: string; imageUrl: string; focus?: ImageFocus; active: boolean; secret?: boolean; show: () => void }

function MapThumb({ t, busy }: { t: Thumb; busy: boolean }) {
  return (
    <li className={t.active ? 'active' : ''}>
      <button type="button" disabled={busy || t.active} onClick={t.show}
        aria-label={t.active ? `${t.name} (na mesa)` : `Mostrar ${t.name} na mesa`}>
        <FocusImage src={t.imageUrl} focus={t.focus} />
        <span className="dash-map-name">{t.name}{t.secret && <small> · secreto</small>}</span>
        {t.active ? <span className="badge">na mesa</span> : <span className="dash-map-go"><MonitorUp size={14} aria-hidden />mostrar</span>}
      </button>
    </li>
  )
}

const SCREEN_NAME: Record<string, string> = {
  mesa: 'tela da mesa', controle: 'controle do mapa', jogo: 'painel da sessão', ficha: 'ficha', app: 'navegando',
}

// Quem está conectado agora (uma linha por pessoa; as telas abertas ao lado).
function OnlinePanel({ status, online }: { status: string; online: OnlineUser[] }) {
  const people = new Map<string, { u: OnlineUser; screens: Set<string> }>()
  for (const u of online) {
    const p = people.get(u.userId) ?? { u, screens: new Set<string>() }
    p.screens.add(SCREEN_NAME[u.screen] ?? u.screen)
    people.set(u.userId, p)
  }
  const tables = online.filter((u) => u.screen === 'mesa').length
  return (
    <section className="card dash-online" aria-label="Conectados">
      <h3 className="label inline"><Users size={14} aria-hidden />Conectados · {people.size}</h3>
      {status !== 'online' ? <p className="warn">sem conexão em tempo real — reconectando…</p> : (
        <>
          {tables === 0 && <p className="warn small-note">Nenhuma tela da mesa aberta (abra /mesa na TV).</p>}
          <ul>
            {[...people.values()].map(({ u, screens }) => (
              <li key={u.userId}>
                <span className="presence-dot on" aria-hidden />
                <strong>{u.username}</strong>{u.master && <span className="badge">mestre</span>}
                <small className="muted">{[...screens].join(', ')}</small>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
