import { ChevronLeft, ChevronRight, House, Search, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { useCompendiumSearch, useSources, useSourceTitle } from '../../api/hooks'
import type { EntrySummary } from '../../api/types'
import { ErrorBox, Loading, Page } from '../../components/common'
import { KindIcon } from '../../components/KindIcon'
import { SUB_NAV } from '../../lib/compendiumNav'
import { displayName, KIND_PT } from '../../lib/format'
import { ALL_FILTER_PARAMS, FILTER_PARAMS, formatCR } from '../../lib/compendiumFilters'
import { CompendiumNav } from './CompendiumNav'
import { KindFilters } from './KindFilters'
import { PackageShelf } from './PackageShelf'

const PAGE = 50

// /compendio?source=common&kind=spells&q=fire&p=0
// Sem nada escolhido, a entrada são os pacotes da campanha (ADR 0040).
// Os filtros ficam na URL: dá para voltar, recarregar e mandar o link para alguém.
export function CompendiumPage() {
  const [params, setParams] = useSearchParams()
  const kind = params.get('kind') ?? ''
  const q = params.get('q') ?? ''
  const page = Number(params.get('p') ?? 0)
  const sources = useSources()
  const packages = (sources.data ?? []).filter((p) => p.enabled)
  // link antigo para um pacote que a campanha não usa: vale como "todos"
  const wanted = params.get('source') ?? ''
  const source = sources.data && !packages.some((p) => p.source === wanted) ? '' : wanted
  const shelf = !kind && !q && !source
  const filters = Object.fromEntries((FILTER_PARAMS[kind] ?? []).map((f) => [f, params.get(f) ?? '']))
  const res = useCompendiumSearch({ kind, q, source, filters, limit: PAGE, offset: page * PAGE })

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    if (k !== 'p') next.delete('p')
    // trocar o tipo descarta os filtros do tipo anterior (escola não faz sentido em monstro)
    if (k === 'kind') ALL_FILTER_PARAMS.forEach((f) => next.delete(f))
    // e trocar de pacote larga o tipo que ele não tem, com os filtros junto
    if (k === 'source' && v && kind && !packages.find((p) => p.source === v)?.kinds.some((x) => x.kind === kind)) {
      for (const f of ['kind', ...ALL_FILTER_PARAMS]) next.delete(f)
    }
    setParams(next, { replace: k === 'q' })
  }
  const clearFilters = () => {
    const next = new URLSearchParams(params)
    ALL_FILTER_PARAMS.filter((f) => f !== SUB_NAV[kind]?.param).forEach((f) => next.delete(f))
    next.delete('p')
    setParams(next)
  }

  const total = res.data?.total ?? 0
  const pages = Math.ceil(total / PAGE)

  const subParam = SUB_NAV[kind]?.param ?? ''

  // Menu de tipos/subtipos à esquerda (ADR 0032); busca, livro, filtros e lista à direita.
  return (
    <Page title="Compêndio">
      <div className="compendium-hub">
        <CompendiumNav kind={kind} source={source} sub={subParam ? params.get(subParam) ?? '' : ''} set={setParam} />
        <div className="compendium-main">
          <div className="compendium-top">
            <div className="search-box">
              <Search size={18} aria-hidden />
              <input type="search" className="search" aria-label="Buscar no compêndio" value={q} autoFocus
                placeholder={kind ? `Buscar em ${(KIND_PT[kind] ?? kind).toLowerCase()}…` : 'Buscar magia, monstro, item… (inglês ou português)'}
                onChange={(e) => setParam('q', e.target.value)} />
              {q && (
                <button type="button" className="ghost icon" aria-label="Limpar busca" onClick={() => setParam('q', '')}>
                  <X size={16} aria-hidden />
                </button>
              )}
            </div>
            <label className="field source-field">
              <span>Pacote</span>
              <select value={source} onChange={(e) => setParam('source', e.target.value)}>
                <option value="">Todos</option>
                {packages.map((s) => <option key={s.source} value={s.source}>{s.title} ({s.entries})</option>)}
              </select>
            </label>
          </div>

          <KindFilters kind={kind} source={source} values={filters} set={setParam} clear={clearFilters} />

          <ErrorBox error={sources.error ?? res.error} />
          {shelf ? (sources.isLoading ? <Loading /> : <PackageShelf packages={packages} open={(src) => setParam('source', src)} />) : (
            <>
              <p className="result-count label" aria-live="polite">
                {res.isLoading ? 'buscando…' : `${total.toLocaleString('pt-BR')} ${total === 1 ? 'resultado' : 'resultados'}`}
                {pages > 1 && ` · página ${page + 1} de ${pages}`}
              </p>
              {res.isLoading && <Loading />}
              {res.data && res.data.items.length === 0 && (
                <div className="empty">
                  <p>Nada encontrado{q ? <> para <strong>“{q}”</strong></> : ''}.</p>
                  <p className="muted">Tente outro nome (em inglês costuma achar mais), ou tire os filtros.</p>
                </div>
              )}
              {res.data && res.data.items.length > 0 && (
                <ul className="entry-list">
                  {res.data.items.map((e) => <EntryRow key={`${e.kind}/${e.source}/${e.slug}`} e={e} showKind={!kind} />)}
                </ul>
              )}

              {pages > 1 && (
                <nav className="pager" aria-label="Páginas">
                  <button type="button" disabled={page === 0} onClick={() => setParam('p', String(page - 1))}>
                    <ChevronLeft size={16} aria-hidden />Anterior
                  </button>
                  <span className="label">{page + 1} / {pages}</span>
                  <button type="button" disabled={page + 1 >= pages} onClick={() => setParam('p', String(page + 1))}>
                    Próxima<ChevronRight size={16} aria-hidden />
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </Page>
  )
}

// Uma linha: ícone do tipo · nome + resumo · tipo/livro em rótulo mono.
// O link cobre a linha inteira (alvo grande no celular).
function EntryRow({ e, showKind }: { e: EntrySummary; showKind: boolean }) {
  const sourceTitle = useSourceTitle()
  const summary = metaLine(e)
  return (
    <li>
      <Link to={`/compendio/${e.kind}/${e.slug}`} className="entry-row">
        <KindIcon kind={e.kind} />
        <span className="entry-main">
          <span className="entry-name">{displayName(e)}</span>
          {summary && <span className="entry-meta">{summary}</span>}
        </span>
        <span className="entry-tags">
          {showKind && <span className="badge">{KIND_PT[e.kind] ?? e.kind}</span>}
          {e.source === 'mesa'
            ? <span className="badge"><House size={11} aria-hidden />mesa</span>
            : <span className="badge source" title={sourceTitle(e.source)}>{e.source === 'srd-5.1' ? 'SRD' : sourceTitle(e.source)}</span>}
        </span>
      </Link>
    </li>
  )
}

// Resumo de uma linha a partir do "meta" (ADR 0011).
function metaLine(e: EntrySummary): string {
  const m = e.meta
  switch (e.kind) {
    case 'spells':
      return [m.level === 0 ? 'truque' : `${m.level}º círculo`, m.school, m.concentration && 'concentração', m.ritual && 'ritual']
        .filter(Boolean).join(' · ')
    case 'monsters':
      return [`ND ${formatCR(m.cr as number)}`, m.size, m.type].filter(Boolean).join(' · ')
    case 'equipment':
      // "Armaduras · Leves" diz mais que "Armor" (subcategoria da barra lateral, ADR 0032)
      return [m.sub ? `${SUB_NAV.equipment.groups!(String(m.sub))} · ${SUB_NAV.equipment.label(String(m.sub))}` : m.category, m.cost, m.weight ? `${m.weight} lb` : ''].filter(Boolean).join(' · ')
    case 'magic-items':
      return [m.rarity, m.category].filter(Boolean).join(' · ')
    case 'classes':
      return `dado de vida d${m.hitDie}`
    case 'races':
      return [m.size, m.speed && `${m.speed} ft`].filter(Boolean).join(' · ')
    case 'subclasses':
    case 'subraces':
      return String(m.class ?? m.race ?? '')
    case 'features':
      return [m.class, m.subclass, m.level && `nível ${m.level}`].filter(Boolean).join(' · ')
    default:
      return ''
  }
}
