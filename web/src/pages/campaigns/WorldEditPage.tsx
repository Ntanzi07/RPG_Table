import { VenetianMask } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { useCompendiumSearch, useMaps, useWorldActions, useWorldEntry } from '../../api/hooks'
import type { PhotoChange, WorldEntry, WorldInput, WorldKind } from '../../api/types'
import { ErrorBox, Field, Loading, Page } from '../../components/common'
import { Markdown } from '../../components/Markdown'
import { KINDS, TEMPLATES, entryPath, kindInfo, sectionPath } from '../world/kinds'
import { useCampaignCtx } from './ctx'
import { EntryImagePicker } from './EntryImagePicker'

// /campanhas/:cid/nova?tipo=place&dentro=<id> e /campanhas/:cid/e/:slug/editar — só o mestre.
export function WorldNewPage() {
  const [params] = useSearchParams()
  const kind = (params.get('tipo') as WorldKind) || 'place'
  const parentId = params.get('dentro') ?? ''
  return <WorldForm key={`${kind}-${parentId}`} initial={{ ...EMPTY, kind, body: TEMPLATES[kind], parentId }} />
}

export function WorldEditPage() {
  const { slug = '' } = useParams()
  const { campaign } = useCampaignCtx()
  const { data, isLoading, error } = useWorldEntry(campaign.id, slug)
  if (isLoading) return <Loading />
  if (error || !data) return <ErrorBox error={error} />
  return <WorldForm key={data.slug} entry={data} initial={fromEntry(data)} />
}

const EMPTY: WorldInput = {
  kind: 'place', title: '', summary: '', body: '', masterNotes: '', parentId: '',
  mapId: '', monsterSlug: '', monsterSource: '', revealed: false, period: '', layout: 'wide', crop: {},
}

const fromEntry = (e: WorldEntry): WorldInput => ({
  kind: e.kind, title: e.title, summary: e.summary, body: e.body, masterNotes: e.master?.notes ?? '',
  parentId: e.parentId ?? '', mapId: e.master?.mapId ?? '', monsterSlug: e.master?.monsterSlug ?? '',
  monsterSource: e.master?.monsterSource ?? '', revealed: e.revealed, period: e.period ?? '', layout: e.layout, crop: e.crop,
})

// "Dentro de" sugerido por tipo: lugar dentro de lugar, evento dentro de um capítulo da lore…
const PARENT_KINDS: Record<WorldKind, WorldKind[]> = {
  place: ['place'], faction: ['place', 'faction'], npc: ['place', 'faction'], event: ['lore'], lore: ['lore'],
}
const PARENT_HINT: Record<WorldKind, string> = {
  place: 'ex.: a Câmara de Nysara fica dentro da Prisão Eterna',
  faction: 'onde a facção fica (opcional)',
  npc: 'onde o personagem vive, ou a facção dele (opcional)',
  event: 'o capítulo da lore em que o evento acontece',
  lore: 'normalmente nenhum: capítulos ficam na linha do tempo da lore',
}

function WorldForm({ initial, entry }: { initial: WorldInput; entry?: WorldEntry }) {
  const { campaign, world } = useCampaignCtx()
  const cid = campaign.id
  const [f, setF] = useState(initial)
  const [preview, setPreview] = useState(false)
  const set = <K extends keyof WorldInput>(k: K, v: WorldInput[K]) => setF({ ...f, [k]: v })
  const { save, image } = useWorldActions(cid)
  // imagem nova, ainda não enviada
  const [draft, setDraft] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url) }, [draft])
  function pickImage({ file, crop, layout = 'wide' }: PhotoChange) {
    if (file) setDraft({ file, url: URL.createObjectURL(file) })
    setF({ ...f, crop, layout })
  }
  function resetImage() {
    setDraft(null)
    setF({ ...f, crop: initial.crop, layout: initial.layout })
  }
  // a entrada nova já criada: se só o envio da imagem falhar, salvar de novo não duplica
  const [created, setCreated] = useState<string>()
  const busy = save.isPending || image.isPending
  const maps = useMaps()
  const nav = useNavigate()

  // "dentro de": qualquer entrada menos ela mesma (o servidor barra ciclos);
  // as do tipo que faz sentido vêm primeiro
  const candidates = world.filter((e) => e.slug !== entry?.slug)
  const preferred = candidates.filter((e) => PARENT_KINDS[f.kind].includes(e.kind))
  const rest = candidates.filter((e) => !PARENT_KINDS[f.kind].includes(e.kind))
  const timeline = f.kind === 'event' || f.kind === 'lore'

  function submit(ev: React.FormEvent) {
    ev.preventDefault()
    if (busy) return
    image.reset()
    save.mutate({ slug: entry?.slug ?? created, data: f }, {
      onSuccess: ({ slug }) => {
        const done = () => nav(entryPath(cid, slug))
        if (!draft) return done()
        setCreated(slug)
        image.mutate({ slug, file: draft.file }, { onSuccess: done })
      },
    })
  }
  // voltar/cancelar: para a entrada; numa nova "dentro de" algo, para esse algo
  const from = world.find((e) => e.id === initial.parentId)
  const backTo = entry ? { to: entryPath(cid, entry.slug), label: entry.title }
    : from ? { to: entryPath(cid, from.slug), label: from.title }
      : { to: sectionPath(cid, initial.kind), label: kindInfo(initial.kind).plural }
  const cancel = () => nav(backTo.to)

  return (
    <Page title={entry ? `Editar: ${entry.title}` : `Novo: ${kindInfo(f.kind).label}`}
      back={backTo}>
      <form onSubmit={submit} className="world-form">
        <div className="row">
          <Field label="Tipo">
            <select value={f.kind} onChange={(e) => {
              const k = e.target.value as WorldKind
              // troca o modelo só se o texto ainda for o modelo do tipo anterior
              setF({ ...f, kind: k, body: !f.body.trim() || f.body === TEMPLATES[f.kind] ? TEMPLATES[k] : f.body })
            }}>
              {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
            </select>
          </Field>
          <Field label="Título"><input required maxLength={120} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="A Prisão Eterna" /></Field>
          <Field label="Dentro de" hint={PARENT_HINT[f.kind]}>
            <select value={f.parentId} onChange={(e) => set('parentId', e.target.value)}>
              <option value="">— nenhum —</option>
              {preferred.length > 0 && <optgroup label="Sugeridos">{preferred.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</optgroup>}
              {rest.length > 0 && <optgroup label="Outros">{rest.map((p) => <option key={p.id} value={p.id}>{p.title} ({kindInfo(p.kind).label})</option>)}</optgroup>}
            </select>
          </Field>
        </div>
        <div className="row">
          <Field label="Resumo" hint="uma ou duas frases — aparece nas listas e na linha do tempo">
            <input maxLength={500} value={f.summary} onChange={(e) => set('summary', e.target.value)} />
          </Field>
          {timeline && (
            <Field label="Quando" hint='na história: "Dia 1", "Sessão 3", "Ano 312"'>
              <input maxLength={80} value={f.period} onChange={(e) => set('period', e.target.value)} />
            </Field>
          )}
        </div>

        <Field label="Texto (o que os jogadores leem quando revelado)"
          hint="Markdown: ## título, **negrito**, - lista. Ligue personagens e lugares com [[Nome da entrada]]: eles aparecem como “citados” na linha do tempo.">
          <div className="row compact">
            <button type="button" className={!preview ? 'active' : ''} onClick={() => setPreview(false)}>Escrever</button>
            <button type="button" className={preview ? 'active' : ''} onClick={() => setPreview(true)}>Prévia</button>
          </div>
          {preview ? <div className="card"><Markdown text={f.body} campaign={cid} /></div>
            : <textarea rows={16} value={f.body} onChange={(e) => set('body', e.target.value)} />}
        </Field>

        <fieldset className="master-box">
          <legend className="inline"><VenetianMask size={16} aria-hidden />Só o mestre (nunca vai para os jogadores)</legend>
          <label className="inline">
            <input type="checkbox" checked={f.revealed} onChange={(e) => set('revealed', e.target.checked)} />
            revelada aos jogadores
          </label>
          <Field label="Notas secretas" hint="Markdown também">
            <textarea rows={6} value={f.masterNotes} onChange={(e) => set('masterNotes', e.target.value)} />
          </Field>
          <div className="row">
            <Field label="Mapa deste lugar">
              <select value={f.mapId} onChange={(e) => set('mapId', e.target.value)}>
                <option value="">— nenhum —</option>
                {maps.data?.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.kind === 'scene' ? 'imagem do lugar' : 'mapa de mesa'})</option>)}
              </select>
            </Field>
            <MonsterPick slug={f.monsterSlug} onPick={(slug, source) => setF({ ...f, monsterSlug: slug, monsterSource: source })} />
          </div>
        </fieldset>

        <EntryImagePicker src={draft?.url ?? entry?.imageUrl} saved={!!entry?.imageUrl} entry={f} onPick={pickImage}
          onReset={draft || f.crop !== initial.crop ? resetImage : undefined} />

        <ErrorBox error={save.error ?? image.error} />
        <div className="row compact">
          <button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
          <button type="button" className="ghost" onClick={cancel}>Cancelar</button>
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
