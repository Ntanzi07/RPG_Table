import { BookOpen, Castle, Image as ImageIcon, Map as MapIcon, MonitorUp, Settings2, Users, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useMapActions, useMaps, useScenes } from '../../api/hooks'
import type { OnlineUser, SocketStatus } from '../../api/socket'
import type { ImageFocus } from '../../api/types'
import { ErrorBox, Loading } from '../../components/common'
import { FocusImage } from '../../components/FocusImage'
import { useCampaignId } from '../../lib/campaign'
import { cropOf } from '../../lib/crop'

// Aba "Mesa": o que a TV mostra, quem está conectado e os atalhos de preparo.
// stageId: o mapa no palco do mestre; onPrepare abre um mapa lá sem mudar a mesa.
export function TablePanel({ status, online, stageId, onPrepare }: {
  status: SocketStatus; online: OnlineUser[]; stageId: string; onPrepare: (mapId: string) => void
}) {
  const campaignId = useCampaignId() || undefined
  return (
    <>
      <TablePicker campaignId={campaignId} stageId={stageId} onPrepare={onPrepare} />
      <OnlinePanel status={status} online={online} />
      <nav className="panel-section dash-links" aria-label="Atalhos do mestre">
        <h3 className="label">Preparar</h3>
        {campaignId && <Link to={`/campanhas/${campaignId}`}><Castle size={16} aria-hidden />Mundo da campanha</Link>}
        <Link to="/mestre/mapas"><MapIcon size={16} aria-hidden />Mapas e cenários</Link>
        <Link to="/mestre/conteudo"><BookOpen size={16} aria-hidden />Conteúdo da mesa</Link>
        <Link to="/campanhas"><Settings2 size={16} aria-hidden />Trocar de campanha</Link>
      </nav>
    </>
  )
}

// Trocar o que a tela da mesa mostra.
//  · Cenários: os LUGARES da campanha que têm imagem (o banner da entrada no Mundo) — a mesa
//    mostra só a ilustração, para o roleplay. Imagens enviadas como "imagem do lugar" vêm depois.
//  · Batalha: clicar no mapa abre só no palco do mestre; "Mostrar na mesa" é outro botão.
function TablePicker({ campaignId, stageId, onPrepare }: { campaignId?: string; stageId: string; onPrepare: (mapId: string) => void }) {
  const maps = useMaps()
  const scenes = useScenes()
  const { setActive, setScene } = useMapActions()
  const [tab, setTab] = useState<'scene' | 'battle'>(stageId ? 'battle' : 'scene')
  const busy = setActive.isPending || setScene.isPending
  const battles = (maps.data ?? []).filter((m) => m.kind === 'battle')
  const uploaded = (maps.data ?? []).filter((m) => m.kind === 'scene')
  const thumbs: Thumb[] = tab === 'battle'
    ? battles.map((m) => ({
        id: m.id, name: m.name, imageUrl: m.imageUrl, active: m.active, show: () => setActive.mutate(m.id),
        prepare: () => onPrepare(m.id), onStage: m.id === stageId,
      }))
    : [
        ...(scenes.data ?? []).map((e) => ({
          id: e.id, name: e.title, imageUrl: e.imageUrl, focus: cropOf(e.crop, 'card'), active: e.active, secret: !e.revealed, show: () => setScene.mutate(e.id),
        })),
        ...uploaded.map((m) => ({ id: m.id, name: m.name, imageUrl: m.imageUrl, active: m.active, show: () => setActive.mutate(m.id) })),
      ]
  const loading = tab === 'battle' ? maps.isLoading : scenes.isLoading

  return (
    <section className="panel-section dash-table" aria-label="Pôr na mesa">
      <h3 className="label">Pôr na mesa</h3>
      <div className="chips" role="group" aria-label="Tipo">
        <button type="button" aria-pressed={tab === 'scene'} className={tab === 'scene' ? 'active' : ''} onClick={() => setTab('scene')}>
          <ImageIcon size={14} aria-hidden />Cenários
        </button>
        <button type="button" aria-pressed={tab === 'battle'} className={tab === 'battle' ? 'active' : ''} onClick={() => setTab('battle')}>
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

type Thumb = { id: string; name: string; imageUrl: string; focus?: ImageFocus; active: boolean; secret?: boolean; show: () => void; prepare?: () => void; onStage?: boolean }

function MapThumb({ t, busy }: { t: Thumb; busy: boolean }) {
  return (
    <li className={t.active ? 'active' : ''}>
      <button type="button" className="dash-thumb" disabled={t.prepare ? t.onStage : busy || t.active} onClick={t.prepare ?? t.show}
        aria-label={t.prepare ? (t.onStage ? `${t.name} (aberto no palco)` : `Abrir ${t.name} no palco`) : t.active ? `${t.name} (na mesa)` : `Mostrar ${t.name} na mesa`}>
        <FocusImage src={t.imageUrl} focus={t.focus} />
        <span className="dash-map-name">{t.name}{t.secret && <small> · secreto</small>}</span>
        {t.active ? <span className="badge">na mesa</span> : t.onStage ? <span className="badge">só você vê</span>
          : t.prepare ? <span className="dash-map-go"><Wrench size={14} aria-hidden />preparar</span> : <span className="dash-map-go"><MonitorUp size={14} aria-hidden />mostrar</span>}
      </button>
      {t.prepare && !t.active && (
        <button type="button" className="small-btn" disabled={busy} aria-label={`Mostrar ${t.name} na mesa`} onClick={t.show}><MonitorUp size={14} aria-hidden />Mostrar na mesa</button>
      )}
    </li>
  )
}

const SCREEN_NAME: Record<string, string> = {
  mesa: 'tela da mesa', controle: 'preparando mapa', jogo: 'sessão', ficha: 'ficha', app: 'navegando',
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
    <section className="panel-section dash-online" aria-label="Conectados">
      <h3 className="label inline"><Users size={14} aria-hidden />Conectados · {people.size}</h3>
      {status !== 'online' ? <p className="warn">sem conexão em tempo real — reconectando…</p> : (
        <>
          {tables === 0 && <p className="warn small-note">Nenhuma tela da mesa aberta (abra a Mesa na TV).</p>}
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
