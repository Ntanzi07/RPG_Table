import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCompendiumSearch, useDeleteMesa, useEntry, useKindList, useSaveMesa } from '../../../api/hooks'
import { ErrorBox, Field, Loading, Page } from '../../../components/common'
import { ABILITIES, ABILITY_PT, displayName, KIND_PT } from '../../../lib/format'
import { SCHEMAS, type FieldDef, type FormValues } from './schemas'

// /mestre/conteudo — tudo o que a mesa cadastrou.
export function MesaListPage() {
  const { data, isLoading, error } = useCompendiumSearch({ source: 'mesa', limit: 200 })
  return (
    <Page title="Conteúdo da mesa">
      <p className="muted">
        O que o SRD não tem: cadastre a <strong>mecânica</strong>, um <strong>resumo com suas palavras</strong> e a
        <strong> página do livro</strong>. Vale só nesta campanha. Usar o mesmo nome de algo do SRD substitui a versão
        original (regra da casa).
      </p>
      <div className="chips">
        {Object.entries(SCHEMAS).map(([kind, s]) => (
          <Link key={kind} to={`/mestre/conteudo/novo/${kind}`} className="button">＋ {s.label}</Link>
        ))}
      </div>
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {data && data.items.length === 0 && <p className="muted">Nada cadastrado ainda.</p>}
      <table className="list">
        <tbody>
          {data?.items.map((e) => (
            <tr key={e.id}>
              <td><Link to={`/compendio/${e.kind}/${e.slug}`}>{e.name}</Link></td>
              <td className="muted">{KIND_PT[e.kind] ?? e.kind}</td>
              <td><Link to={`/mestre/conteudo/${e.kind}/${e.slug}/editar`}>editar</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Page>
  )
}

// /mestre/conteudo/novo/:kind
export function MesaNewPage() {
  const { kind = '' } = useParams()
  if (!SCHEMAS[kind]) return <p className="error">Tipo não suportado.</p>
  return <MesaForm kind={kind} initialName="" initial={{}} />
}

// /mestre/conteudo/:kind/:slug/editar
export function MesaEditPage() {
  const { kind = '', slug = '' } = useParams()
  const { data, isLoading, error } = useEntry(kind, slug)
  if (isLoading) return <Loading />
  if (!data) return <ErrorBox error={error} />
  if (data.source !== 'mesa') return <p className="error">Só conteúdo da mesa pode ser editado.</p>
  const form = (data.data._form ?? {}) as FormValues
  return <MesaForm kind={kind} id={data.id} initialName={data.name} initial={form} />
}

function MesaForm({ kind, id, initialName, initial }: { kind: string; id?: string; initialName: string; initial: FormValues }) {
  const schema = SCHEMAS[kind]
  const [name, setName] = useState(initialName)
  const [f, setF] = useState<FormValues>(initial)
  const set = (k: string, v: unknown) => setF((prev) => ({ ...prev, [k]: v }))
  const save = useSaveMesa(id)
  const del = useDeleteMesa()
  const nav = useNavigate()

  function onSave() {
    const data = { ...schema.toData(f), _form: f }
    save.mutate({ kind, name, data }, {
      onSuccess: (res) => {
        if (res.overridesSrd) alert('Este nome já existe no SRD: a versão da mesa passa a valer (regra da casa).')
        nav(`/compendio/${kind}/${res.entry.slug}`)
      },
    })
  }

  return (
    <Page title={`${id ? 'Editar' : 'Nova'} ${schema.label.toLowerCase()} da mesa`} actions={<>
      {id && <button className="danger" onClick={() => confirm(`Apagar "${name}"?`) && del.mutate(id, { onSuccess: () => nav('/mestre/conteudo') })}>Apagar</button>}
      <button onClick={onSave} disabled={save.isPending || !name.trim()}>Salvar</button>
    </>}>
      <ErrorBox error={save.error ?? del.error} />
      <div className="card">
        <Field label="Nome"><input value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        {schema.fields.filter((fd) => !fd.show || fd.show(f)).map((fd) => (
          <FormField key={fd.key} fd={fd} value={f[fd.key]} onChange={(v) => set(fd.key, v)} />
        ))}
      </div>
    </Page>
  )
}

// Desenha um campo a partir da definição do esquema.
function FormField({ fd, value, onChange }: { fd: FieldDef; value: any; onChange: (v: unknown) => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  switch (fd.type) {
    case 'text':
      return <Field label={fd.label} hint={fd.hint}><input value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></Field>
    case 'number':
      return <Field label={fd.label} hint={fd.hint}><input type="number" step="any" value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></Field>
    case 'textarea':
      return <Field label={fd.label} hint={fd.hint}><textarea rows={4} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /></Field>
    case 'checkbox':
      return <label className="inline field"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> {fd.label}</label>
    case 'select':
      return (
        <Field label={fd.label} hint={fd.hint}>
          <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
            <option value="">—</option>
            {fd.options!.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </Field>
      )
    case 'ref':
      return <Field label={fd.label} hint={fd.hint}><RefSelect kind={fd.kind!} value={value} onChange={onChange} /></Field>
    case 'refs':
      return <Field label={fd.label} hint={fd.hint}><RefMulti kind={fd.kind!} value={value ?? []} onChange={onChange} /></Field>
    case 'bonuses':
      return <Field label={fd.label}><Bonuses value={value ?? []} onChange={onChange} /></Field>
    case 'named-list':
      return <Field label={fd.label}><NamedList value={value ?? []} withLevel={fd.withLevel} onChange={onChange} /></Field>
  }
}

type R = { slug: string; name: string }

function RefSelect({ kind, value, onChange }: { kind: string; value?: R; onChange: (v: R | undefined) => void }) {
  const { data } = useKindList(kind)
  return (
    <select value={value?.slug ?? ''} onChange={(e) => {
      const it = data?.items.find((x) => x.slug === e.target.value)
      onChange(it ? { slug: it.slug, name: it.name } : undefined)
    }}>
      <option value="">—</option>
      {data?.items.map((e) => <option key={e.slug} value={e.slug}>{displayName(e)}</option>)}
    </select>
  )
}

function RefMulti({ kind, value, onChange }: { kind: string; value: R[]; onChange: (v: R[]) => void }) {
  const { data } = useKindList(kind)
  const has = (slug: string) => value.some((v) => v.slug === slug)
  return (
    <div className="columns multi">
      {data?.items.map((e) => (
        <label key={e.slug} className="inline">
          <input type="checkbox" checked={has(e.slug)}
            onChange={() => onChange(has(e.slug) ? value.filter((v) => v.slug !== e.slug) : [...value, { slug: e.slug, name: e.name }])} />
          {displayName(e)}
        </label>
      ))}
    </div>
  )
}

function Bonuses({ value, onChange }: { value: { ability: string; bonus: number }[]; onChange: (v: unknown) => void }) {
  const upd = (i: number, p: object) => onChange(value.map((b, j) => (j === i ? { ...b, ...p } : b)))
  return (
    <div>
      {value.map((b, i) => (
        <div key={i} className="row compact">
          <select value={b.ability} onChange={(e) => upd(i, { ability: e.target.value })}>
            <option value="">—</option>
            {ABILITIES.map((a) => <option key={a} value={a}>{ABILITY_PT[a]}</option>)}
          </select>
          <input type="number" value={b.bonus} onChange={(e) => upd(i, { bonus: Number(e.target.value) })} />
          <button type="button" className="link" onClick={() => onChange(value.filter((_, j) => j !== i))}>remover</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, { ability: '', bonus: 1 }])}>＋ bônus</button>
    </div>
  )
}

function NamedList({ value, withLevel, onChange }: { value: FormValues[]; withLevel?: boolean; onChange: (v: unknown) => void }) {
  const upd = (i: number, p: object) => onChange(value.map((x, j) => (j === i ? { ...x, ...p } : x)))
  return (
    <div>
      {value.map((x, i) => (
        <div key={i} className="card named">
          <div className="row compact">
            {withLevel && <input type="number" min={1} max={20} placeholder="nível" value={x.level ?? ''} onChange={(e) => upd(i, { level: e.target.value })} />}
            <input placeholder="nome" value={x.name ?? ''} onChange={(e) => upd(i, { name: e.target.value })} />
            <button type="button" className="link" onClick={() => onChange(value.filter((_, j) => j !== i))}>remover</button>
          </div>
          <textarea rows={2} placeholder="o que faz (suas palavras)" value={x.desc ?? ''} onChange={(e) => upd(i, { desc: e.target.value })} />
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, {}])}>＋ adicionar</button>
    </div>
  )
}
