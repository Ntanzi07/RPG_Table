import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { useCompendiumSearch, useMaps, useWorld, useWorldActions, useWorldEntry } from '../../api/hooks'
import type { WorldEntry, WorldInput, WorldKind } from '../../api/types'
import { ErrorBox, Field, Loading, Page } from '../../components/common'
import { Markdown } from '../../components/Markdown'
import { KINDS, TEMPLATES } from './kinds'

// /mundo/nova?tipo=place e /mundo/:slug/editar — só o mestre.
export function WorldNewPage() {
  const [params] = useSearchParams()
  const kind = (params.get('tipo') as WorldKind) || 'place'
  const parentId = params.get('dentro') ?? ''
  return <WorldForm initial={{ ...EMPTY, kind, body: TEMPLATES[kind], parentId }} />
}

export function WorldEditPage() {
  const { slug = '' } = useParams()
  const { data, isLoading, error } = useWorldEntry(slug)
  if (isLoading) return <Loading />
  if (error || !data) return <ErrorBox error={error} />
  return <WorldForm key={data.slug} entry={data} initial={fromEntry(data)} />
}

const EMPTY: WorldInput = {
  kind: 'place', title: '', summary: '', body: '', masterNotes: '', parentId: '',
  mapId: '', monsterSlug: '', monsterSource: '', revealed: false,
}

const fromEntry = (e: WorldEntry): WorldInput => ({
  kind: e.kind, title: e.title, summary: e.summary, body: e.body, masterNotes: e.master?.notes ?? '',
  parentId: e.parentId ?? '', mapId: e.master?.mapId ?? '', monsterSlug: e.master?.monsterSlug ?? '',
  monsterSource: e.master?.monsterSource ?? '', revealed: e.revealed,
})

function WorldForm({ initial, entry }: { initial: WorldInput; entry?: WorldEntry }) {
  const [f, setF] = useState(initial)
  const [preview, setPreview] = useState(false)
  const set = <K extends keyof WorldInput>(k: K, v: WorldInput[K]) => setF({ ...f, [k]: v })
  const { save, image } = useWorldActions()
  const all = useWorld()
  const maps = useMaps()
  const nav = useNavigate()

  // "dentro de": qualquer entrada menos ela mesma (o servidor barra ciclos)
  const parents = (all.data ?? []).filter((e) => e.slug !== entry?.slug)

  function submit(ev: React.FormEvent) {
    ev.preventDefault()
    save.mutate({ slug: entry?.slug, data: f }, { onSuccess: (r) => nav(`/mundo/${r.slug}`) })
  }

  return (
    <Page title={entry ? `Editar: ${entry.title}` : 'Nova entrada do Mundo'}>
      <form onSubmit={submit} className="world-form">
        <div className="row">
          <Field label="Tipo">
            <select value={f.kind} onChange={(e) => {
              const k = e.target.value as WorldKind
              // troca o modelo só se o texto ainda for o modelo do tipo anterior
              setF({ ...f, kind: k, body: !f.body.trim() || f.body === TEMPLATES[f.kind] ? TEMPLATES[k] : f.body })
            }}>
              {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.icon} {k.label}</option>)}
            </select>
          </Field>
          <Field label="Título"><input required maxLength={120} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Nysara Hell" /></Field>
          <Field label="Dentro de" hint="ex.: a taverna fica dentro da cidade">
            <select value={f.parentId} onChange={(e) => set('parentId', e.target.value)}>
              <option value="">— nenhum —</option>
              {parents.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Resumo" hint="uma ou duas frases — aparece na lista">
          <input maxLength={500} value={f.summary} onChange={(e) => set('summary', e.target.value)} />
        </Field>

        <Field label="Texto (o que os jogadores leem quando revelado)"
          hint="Markdown: ## título, **negrito**, - lista. Link para outra entrada: [[Nome da entrada]]">
          <div className="row compact">
            <button type="button" className={!preview ? 'active' : ''} onClick={() => setPreview(false)}>Escrever</button>
            <button type="button" className={preview ? 'active' : ''} onClick={() => setPreview(true)}>Prévia</button>
          </div>
          {preview ? <div className="card"><Markdown text={f.body} /></div>
            : <textarea rows={16} value={f.body} onChange={(e) => set('body', e.target.value)} />}
        </Field>

        <fieldset className="master-box">
          <legend>🎭 Só o mestre (nunca vai para os jogadores)</legend>
          <label className="inline">
            <input type="checkbox" checked={f.revealed} onChange={(e) => set('revealed', e.target.checked)} />
            👁 revelada aos jogadores
          </label>
          <Field label="Notas secretas" hint="Markdown também">
            <textarea rows={6} value={f.masterNotes} onChange={(e) => set('masterNotes', e.target.value)} />
          </Field>
          <div className="row">
            <Field label="Mapa deste lugar">
              <select value={f.mapId} onChange={(e) => set('mapId', e.target.value)}>
                <option value="">— nenhum —</option>
                {maps.data?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <MonsterPick slug={f.monsterSlug} onPick={(slug, source) => setF({ ...f, monsterSlug: slug, monsterSource: source })} />
          </div>
        </fieldset>

        {entry && (
          <Field label="Imagem" hint="até 5 MB">
            <input type="file" accept="image/*" onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) image.mutate({ slug: entry.slug, file })
            }} />
            {(image.data?.imageUrl || entry.imageUrl) && <img className="world-thumb" src={image.data?.imageUrl || entry.imageUrl} alt="" />}
          </Field>
        )}
        {!entry && <p className="muted">A imagem você coloca depois de salvar.</p>}

        <ErrorBox error={save.error ?? image.error} />
        <div className="row compact">
          <button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</button>
          <button type="button" onClick={() => nav(entry ? `/mundo/${entry.slug}` : '/mundo')}>Cancelar</button>
        </div>
      </form>
    </Page>
  )
}

// Ficha de combate de um NPC: um monstro do compêndio (ex.: "Veteran" para um guarda experiente).
function MonsterPick({ slug, onPick }: { slug: string; onPick: (slug: string, source: string) => void }) {
  const [q, setQ] = useState('')
  const { data } = useCompendiumSearch({ kind: 'monsters', q, limit: 6 })
  return (
    <Field label="Ficha de combate (compêndio)" hint={slug ? `atual: ${slug}` : 'ex.: veteran, mage, bandit captain'}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="buscar monstro…" />
      {q.trim() && (
        <ul className="pick-list">
          {data?.items.map((e) => (
            <li key={e.id}><button type="button" onClick={() => { onPick(e.slug, e.source); setQ('') }}>{e.name}</button></li>
          ))}
        </ul>
      )}
      {slug && <button type="button" className="link" onClick={() => onPick('', '')}>remover ficha</button>}
    </Field>
  )
}
