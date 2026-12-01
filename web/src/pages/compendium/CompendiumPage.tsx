import { Link, useSearchParams } from 'react-router'
import { useCompendiumSearch, useKinds, useSources, useSourceTitle } from '../../api/hooks'
import type { EntrySummary } from '../../api/types'
import { ErrorBox, Loading, Page } from '../../components/common'
import { displayName, KIND_PT, MAIN_KINDS } from '../../lib/format'

const PAGE = 50

// /compendio?kind=spells&q=fire&p=0
// Os filtros ficam na URL: dá para voltar, recarregar e mandar o link para alguém.
export function CompendiumPage() {
  const [params, setParams] = useSearchParams()
  const kind = params.get('kind') ?? ''
  const q = params.get('q') ?? ''
  const page = Number(params.get('p') ?? 0)
  const source = params.get('source') ?? ''
  const kinds = useKinds()
  const sources = useSources()
  const sourceTitle = useSourceTitle()
  const res = useCompendiumSearch({ kind, q, source, limit: PAGE, offset: page * PAGE })

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'p') next.delete('p')
    setParams(next, { replace: k === 'q' })
  }

  const main = kinds.data?.filter((k) => MAIN_KINDS.includes(k.kind)) ?? []
  const more = kinds.data?.filter((k) => !MAIN_KINDS.includes(k.kind)) ?? []
  const pages = Math.ceil((res.data?.total ?? 0) / PAGE)

  return (
    <Page title="Compêndio">
      <input className="search" placeholder="Buscar (português ou inglês, com ou sem acento)…" value={q}
        onChange={(e) => setParam('q', e.target.value)} autoFocus />
      <div className="chips">
        <button className={!kind ? 'active' : ''} onClick={() => setParam('kind', '')}>Tudo</button>
        {main.map((k) => (
          <button key={k.kind} className={kind === k.kind ? 'active' : ''} onClick={() => setParam('kind', k.kind)}>
            {KIND_PT[k.kind] ?? k.kind} <small>{k.total}</small>
          </button>
        ))}
        <select value={source} onChange={(e) => setParam('source', e.target.value)} title="livro">
          <option value="">Todos os livros</option>
          <option value="mesa">🏠 Da mesa</option>
          {sources.data?.map((s) => <option key={s.source} value={s.source}>{s.title} ({s.entries})</option>)}
        </select>
        <select value={more.some((m) => m.kind === kind) ? kind : ''} onChange={(e) => setParam('kind', e.target.value)}>
          <option value="">Mais…</option>
          {more.map((k) => <option key={k.kind} value={k.kind}>{KIND_PT[k.kind] ?? k.kind} ({k.total})</option>)}
        </select>
      </div>

      {res.isLoading && <Loading />}
      <ErrorBox error={res.error} />
      {res.data && (
        <>
          <p className="muted">{res.data.total} resultado(s)</p>
          <table className="list">
            <tbody>
              {res.data.items.map((e) => (
                <tr key={`${e.kind}/${e.slug}`}>
                  <td><Link to={`/compendio/${e.kind}/${e.slug}`}>{displayName(e)}</Link>
                    {e.namePt && <small className="muted"> {e.name}</small>}</td>
                  <td className="muted">{KIND_PT[e.kind] ?? e.kind}{e.source === 'mesa' && ' 🏠'}</td>
                  <td className="muted"><small>{e.source === 'srd-5.1' ? 'SRD' : sourceTitle(e.source)}</small></td>
                  <td><small>{metaLine(e)}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && (
            <div className="pager">
              <button disabled={page === 0} onClick={() => setParam('p', String(page - 1))}>← anterior</button>
              <span>página {page + 1} de {pages}</span>
              <button disabled={page + 1 >= pages} onClick={() => setParam('p', String(page + 1))}>próxima →</button>
            </div>
          )}
        </>
      )}
    </Page>
  )
}

// Resumo de uma linha a partir do "meta" (ADR 0011).
function metaLine(e: EntrySummary): string {
  const m = e.meta
  switch (e.kind) {
    case 'spells':
      return `${m.level === 0 ? 'truque' : `nível ${m.level}`} · ${m.school}${m.concentration ? ' · concentração' : ''}${m.ritual ? ' · ritual' : ''}`
    case 'monsters':
      return `ND ${m.cr} · ${m.size} ${m.type}`
    case 'equipment':
      return [m.category, m.cost, m.weight ? `${m.weight} lb` : ''].filter(Boolean).join(' · ')
    case 'magic-items':
      return `${m.rarity ?? ''} · ${m.category ?? ''}`
    case 'classes':
      return `d${m.hitDie}`
    case 'races':
      return `${m.size} · ${m.speed} ft`
    case 'subclasses':
    case 'subraces':
      return String(m.class ?? m.race ?? '')
    default:
      return ''
  }
}
