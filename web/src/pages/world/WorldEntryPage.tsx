import { Link, useNavigate, useParams } from 'react-router'

import { useMapActions, useMaps, useWorldActions, useWorldEntry } from '../../api/hooks'
import type { WorldEntry } from '../../api/types'
import { EntryPeek } from '../../components/compendium'
import { ErrorBox, Loading, Page } from '../../components/common'
import { Markdown } from '../../components/Markdown'
import { kindInfo } from './kinds'

// /mundo/:slug — uma entrada. O bloco "só o mestre" só existe na resposta
// do servidor para o mestre (não é escondido aqui: nem chega aos jogadores).
export function WorldEntryPage() {
  const { slug = '' } = useParams()
  const { data: e, isLoading, error } = useWorldEntry(slug)
  if (isLoading) return <Loading />
  if (error || !e) return <Page title="Mundo"><ErrorBox error={error} /><Link to="/mundo">← voltar ao Mundo</Link></Page>
  return <Entry e={e} />
}

function Entry({ e }: { e: WorldEntry }) {
  const k = kindInfo(e.kind)
  const { reveal } = useWorldActions()
  return (
    <Page title={`${k.icon} ${e.title}`} actions={e.master && (
      <>
        <label className="inline">
          <input type="checkbox" checked={e.revealed} onChange={(ev) => reveal.mutate({ slug: e.slug, revealed: ev.target.checked })} />
          {e.revealed ? '👁 revelada aos jogadores' : '🔒 secreta'}
        </label>
        <Link className="button" to={`/mundo/${e.slug}/editar`}>Editar</Link>
      </>
    )}>
      <nav className="breadcrumbs">
        <Link to="/mundo">Mundo</Link>
        {e.ancestors.map((a) => <span key={a.slug}> › <Link to={`/mundo/${a.slug}`}>{a.title}</Link></span>)}
        <span> › {e.title}</span>
      </nav>

      <div className="world-entry">
        <article>
          <p className="muted">{k.label}</p>
          {e.summary && <p className="lead">{e.summary}</p>}
          {e.body ? <Markdown text={e.body} /> : <p className="muted">(sem texto ainda)</p>}
        </article>
        <aside>
          {e.imageUrl && <img src={e.imageUrl} alt={e.title} className="world-image" />}
          {e.children.length > 0 && (
            <section className="card">
              <h3>Dentro de {e.title}</h3>
              <ul>{e.children.map((c) => (
                <li key={c.slug}><Link to={`/mundo/${c.slug}`}>{kindInfo(c.kind).icon} {c.title}</Link>{!c.revealed && ' 🔒'}</li>
              ))}</ul>
            </section>
          )}
          {e.backlinks.length > 0 && (
            <section className="card">
              <h3>Mencionado em</h3>
              <ul>{e.backlinks.map((b) => (
                <li key={b.slug}><Link to={`/mundo/${b.slug}`}>{kindInfo(b.kind).icon} {b.title}</Link>{!b.revealed && ' 🔒'}</li>
              ))}</ul>
            </section>
          )}
          {e.master && <MasterBox e={e} />}
        </aside>
      </div>
    </Page>
  )
}

function MasterBox({ e }: { e: WorldEntry }) {
  const m = e.master!
  const maps = useMaps()
  const actions = useMapActions()
  const { remove } = useWorldActions()
  const nav = useNavigate()
  const map = maps.data?.find((x) => x.id === m.mapId)
  return (
    <section className="card master-box">
      <h3>🎭 Só o mestre</h3>
      {map && (
        <p>
          🗺 Mapa: <Link to={`/mestre/mapas/${map.id}`}>{map.name}</Link>{' '}
          {map.active ? <span className="badge">na mesa</span>
            : <button onClick={() => actions.setActive.mutate(map.id)}>📺 Mostrar na mesa</button>}
        </p>
      )}
      {m.monsterSlug && (
        <p>⚔ Ficha de combate: <EntryPeek kind="monsters" slug={m.monsterSlug} label={m.monsterSlug} /></p>
      )}
      {m.notes ? <Markdown text={m.notes} /> : <p className="muted">Sem notas secretas.</p>}
      <button className="danger" onClick={() => {
        if (confirm(`Apagar "${e.title}"? As entradas dentro dela ficam soltas.`)) remove.mutate(e.slug, { onSuccess: () => nav('/mundo') })
      }}>Apagar entrada</button>
      <ErrorBox error={actions.setActive.error ?? remove.error} />
    </section>
  )
}
