import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useMe, useWorld, useWorldActions } from '../../api/hooks'
import type { WorldItem, WorldKind } from '../../api/types'
import { ErrorBox, Loading, Page } from '../../components/common'
import { KINDS, kindInfo } from './kinds'

// /mundo — a wiki da campanha. Jogadores veem só o que foi revelado;
// o mestre vê tudo, com 🔒 nos segredos e o botão de revelar.
export function WorldPage() {
  const { data: me } = useMe()
  const [params, setParams] = useSearchParams()
  const kind = (params.get('tipo') as WorldKind | null) ?? undefined
  const [q, setQ] = useState('')
  const list = useWorld({ kind, q })
  const all = useWorld() // para as contagens das abas
  const master = !!me?.isMaster

  const count = (k?: WorldKind) => (all.data ?? []).filter((e) => !k || e.kind === k).length

  return (
    <Page title="Mundo" actions={master && (
      <Link className="button" to={`/mundo/nova${kind ? `?tipo=${kind}` : ''}`}>＋ Nova entrada</Link>
    )}>
      <nav className="tabs">
        <button className={!kind ? 'active' : ''} onClick={() => setParams({})}>Tudo ({count()})</button>
        {KINDS.map((k) => (
          <button key={k.kind} className={kind === k.kind ? 'active' : ''} onClick={() => setParams({ tipo: k.kind })}>
            {k.icon} {k.plural} ({count(k.kind)})
          </button>
        ))}
      </nav>
      <input className="search" placeholder="Buscar por nome ou resumo…" value={q} onChange={(e) => setQ(e.target.value)} />

      {list.isLoading && <Loading />}
      <ErrorBox error={list.error} />
      {list.data?.length === 0 && (
        <p className="muted">
          {q ? 'Nada encontrado.' : master
            ? 'Nenhuma entrada ainda. Que tal começar por Nysara Hell?'
            : 'O mestre ainda não revelou nada por aqui. Explore o mundo para descobrir!'}
        </p>
      )}
      <div className="grid">
        {list.data?.map((e) => <WorldCard key={e.id} e={e} master={master} />)}
      </div>
    </Page>
  )
}

function WorldCard({ e, master }: { e: WorldItem; master: boolean }) {
  const { reveal } = useWorldActions()
  const k = kindInfo(e.kind)
  return (
    <div className={`card world-card ${e.revealed ? '' : 'secret'}`}>
      {e.imageUrl && <img src={e.imageUrl} alt="" className="world-thumb" />}
      <Link to={`/mundo/${e.slug}`}><h3>{k.icon} {e.title}</h3></Link>
      <small className="muted">{k.label}</small>
      {e.summary && <p>{e.summary}</p>}
      {master && (
        <label className="inline" title="jogadores só veem entradas reveladas">
          <input type="checkbox" checked={e.revealed} disabled={reveal.isPending}
            onChange={(ev) => reveal.mutate({ slug: e.slug, revealed: ev.target.checked })} />
          {e.revealed ? '👁 revelada' : '🔒 secreta'}
        </label>
      )}
    </div>
  )
}
