import { Eye, EyeOff, Map as MapIcon, MonitorUp, Pencil, Plus, Swords, Trash2, VenetianMask } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'

import { useMapActions, useMaps, useWorldActions, useWorldEntry } from '../../api/hooks'
import type { WorldEntry, WorldItem } from '../../api/types'
import { EntryPeek } from '../../components/compendium'
import { FocusImage } from '../../components/FocusImage'
import { BackLink, ErrorBox, Loading } from '../../components/common'
import { Markdown } from '../../components/Markdown'
import { byPosition, entryPath, indexBySlug, kindInfo, newEntryPath, sectionPath } from '../world/kinds'
import { useCampaignCtx } from './ctx'
import { Timeline, WorldBanner } from './parts'

// /campanhas/:cid/e/:slug — uma entrada do mundo. O bloco "só o mestre" só
// existe na resposta do servidor para o mestre (não é escondido aqui: nem
// chega aos jogadores).
export function WorldEntryPage() {
  const { slug = '' } = useParams()
  const { campaign } = useCampaignCtx()
  const { data: e, isLoading, error } = useWorldEntry(campaign.id, slug)
  if (isLoading) return <Loading />
  if (error || !e) return <div className="page"><BackLink to={`/campanhas/${campaign.id}`} label={campaign.name} /><ErrorBox error={error} /></div>
  return <Entry key={e.slug} e={e} />
}

function Entry({ e }: { e: WorldEntry }) {
  const { campaign, world, master } = useCampaignCtx()
  const cid = campaign.id
  const k = kindInfo(e.kind)
  const { reveal } = useWorldActions(cid)
  const parent = e.ancestors.at(-1)
  // voltar: para o lugar/capítulo de cima, senão para a seção
  const back = parent ? { to: entryPath(cid, parent.slug), label: parent.title } : { to: sectionPath(cid, e.kind), label: k.plural }
  const bySlug = indexBySlug(world)
  const kids = [...e.children].map((c) => bySlug.get(c.slug) ?? c)
  const events = kids.filter((c) => c.kind === 'event').sort(byPosition)
  const others = kids.filter((c) => c.kind !== 'event')

  // Personagem com imagem: retrato inteiro à esquerda, textos à direita (ADR 0036).
  const portrait = e.kind === 'npc' && !!e.imageUrl

  const heading = (
    <>
      <nav className="breadcrumbs" aria-label="Caminho">
        <Link to={sectionPath(cid, e.kind)}>{k.plural}</Link>
        {e.ancestors.map((a) => <span key={a.slug}> › <Link to={entryPath(cid, a.slug)}>{a.title}</Link></span>)}
      </nav>
      <h1>{e.title}</h1>
      <p className="label">{[k.label, e.period].filter(Boolean).join(' · ')}{!e.revealed && ' · secreta'}</p>
    </>
  )
  const tools = master && (
    <div className="entry-tools">
      <button type="button" aria-pressed={e.revealed} disabled={reveal.isPending}
        onClick={() => reveal.mutate({ slug: e.slug, revealed: !e.revealed })}>
        {e.revealed ? <><Eye size={16} aria-hidden />Revelada aos jogadores</> : <><EyeOff size={16} aria-hidden />Secreta — revelar</>}
      </button>
      <Link className="button" to={`${entryPath(cid, e.slug)}/editar`}><Pencil size={15} aria-hidden />Editar</Link>
      {e.kind === 'place' && <Link className="button ghost" to={newEntryPath(cid, 'place', e.id)}><Plus size={15} aria-hidden />Lugar dentro</Link>}
      {e.kind === 'lore' && <Link className="button ghost" to={newEntryPath(cid, 'event', e.id)}><Plus size={15} aria-hidden />Evento neste capítulo</Link>}
      <ErrorBox error={reveal.error} />
    </div>
  )

  return (
    <div className="page world-page">
      <BackLink {...back} />
      {!portrait && (
        <header className={`entry-banner ${e.imageUrl ? '' : 'no-image'}`}>
          {e.imageUrl ? <FocusImage src={e.imageUrl} focus={e.focus} /> : <k.Icon className="entry-banner-icon" aria-hidden />}
          <span className="entry-banner-shade" aria-hidden />
          <div className="entry-banner-info">{heading}</div>
        </header>
      )}
      {!portrait && tools}

      <div className={`world-entry ${portrait ? 'with-portrait' : ''}`}>
        {portrait && <img className="entry-portrait" src={e.imageUrl} alt={`Retrato de ${e.title}`} />}
        <article>
          {portrait && <header className="entry-heading">{heading}</header>}
          {portrait && tools}
          {e.summary && <p className="lead">{e.summary}</p>}
          {e.body ? <Markdown text={e.body} campaign={cid} /> : <p className="muted">(sem texto ainda)</p>}
          {events.length > 0 && (
            <section className="entry-events">
              <h2>Linha do tempo</h2>
              <Timeline items={events} cid={cid} master={master} bySlug={bySlug} />
            </section>
          )}
        </article>
        <aside>
          {others.length > 0 && (
            <section>
              <h3 className="label">Dentro de {e.title}</h3>
              <div className="entry-children">
                {others.sort((a, b) => a.title.localeCompare(b.title)).map((c) => <WorldBanner key={c.slug} e={c as WorldItem} cid={cid} size="sm" />)}
              </div>
            </section>
          )}
          {e.backlinks.length > 0 && (
            <section className="card">
              <h3 className="label">Mencionado em</h3>
              <ul className="ref-list">{e.backlinks.map((b) => {
                const bk = kindInfo(b.kind)
                return <li key={b.slug}><Link to={entryPath(cid, b.slug)}><bk.Icon size={15} aria-hidden />{b.title}</Link></li>
              })}</ul>
            </section>
          )}
          {e.master && <MasterBox e={e} />}
        </aside>
      </div>
    </div>
  )
}

function MasterBox({ e }: { e: WorldEntry }) {
  const { campaign } = useCampaignCtx()
  const m = e.master!
  // mapas: a API lista os da campanha ativa (ADR 0028)
  const maps = useMaps()
  const actions = useMapActions()
  const { remove } = useWorldActions(campaign.id)
  const nav = useNavigate()
  const map = campaign.active ? maps.data?.find((x) => x.id === m.mapId) : undefined
  return (
    <section className="card master-box">
      <h3 className="inline"><VenetianMask size={18} aria-hidden />Só o mestre</h3>
      {map && (
        <p className="inline">
          <MapIcon size={16} aria-hidden />Mapa: <Link to={`/mestre/mapas/${map.id}`}>{map.name}</Link>
          {map.active ? <span className="badge">na mesa</span>
            : <button type="button" className="small" onClick={() => actions.setActive.mutate(map.id)}><MonitorUp size={15} aria-hidden />Mostrar na mesa</button>}
        </p>
      )}
      {m.mapId && !campaign.active && <p className="muted">Tem um mapa ligado. Torne a campanha ativa para mostrá-lo na mesa.</p>}
      {m.monsterSlug && (
        <p className="inline"><Swords size={16} aria-hidden />Ficha de combate: <EntryPeek kind="monsters" slug={m.monsterSlug} label={m.monsterSlug} /></p>
      )}
      {m.notes ? <Markdown text={m.notes} campaign={campaign.id} /> : <p className="muted">Sem notas secretas.</p>}
      <button type="button" className="danger" onClick={() => {
        if (confirm(`Apagar "${e.title}"? As entradas dentro dela ficam soltas.`)) remove.mutate(e.slug, { onSuccess: () => nav(sectionPath(campaign.id, e.kind)) })
      }}><Trash2 size={15} aria-hidden />Apagar entrada</button>
      <ErrorBox error={actions.setActive.error ?? remove.error} />
    </section>
  )
}
