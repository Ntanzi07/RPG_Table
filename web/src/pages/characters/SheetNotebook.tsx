// O "caderno" do jogador, editado direto na ficha (ADR 0031): inventário, moedas, história e notas.
// Tudo pelo PATCH parcial (usePatchCharacter), que nunca mexe em PV, nível ou sessão — o mestre
// pode estar mudando esses ao mesmo tempo pelo painel.
//  · Inventário e moedas: salvam no clique (é coisa de durante o jogo: gastar poção, pagar a taverna).
//  · Textos: editar → Salvar/Cancelar (texto longo não deve salvar letra a letra).
import { Minus, Pencil, Plus, Search, Shield, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useCompendiumSearch, usePatchCharacter } from '../../api/hooks'
import type { CharacterFull, Item } from '../../api/types'
import { EntryPeek } from '../../components/compendium'
import { ErrorBox, Field } from '../../components/common'
import { displayName } from '../../lib/format'

// Moedas na ordem do livro, com as siglas em português.
const COINS: [string, string][] = [['cp', 'PC'], ['sp', 'PP'], ['ep', 'PE'], ['gp', 'PO'], ['pp', 'PL']]
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

export function InventoryTab({ c }: { c: CharacterFull }) {
  const patch = usePatchCharacter(c.id)
  const inv = c.sheet.inventory
  const carry = c.computed.carry
  const over = carry && carry.capacity > 0 && carry.weight > carry.capacity
  const pct = carry?.capacity ? Math.min(100, (carry.weight / carry.capacity) * 100) : 0
  // cada mudança parte da lista mais recente (cliques rápidos no + não se perdem)
  const editInv = (fn: (cur: Item[]) => Item[]) => patch.apply((sh) => ({ inventory: fn(sh.inventory) }))
  const update = (i: number, fn: (it: Item) => Partial<Item>) =>
    editInv((cur) => cur.map((it, j) => (j === i ? { ...it, ...fn(it) } : it)))
  const remove = (i: number) => editInv((cur) => cur.filter((_, j) => j !== i))

  function add(kind: Item['kind'], slug: string, name: string) {
    editInv((cur) => {
      const i = cur.findIndex((it) => it.kind === kind && it.slug === slug)
      return i >= 0 ? cur.map((it, j) => (j === i ? { ...it, qty: it.qty + 1 } : it)) : [...cur, { kind, slug, name, qty: 1, equipped: false }]
    })
  }

  return (
    <div className="sheet-section">
      <h3 className="label">Inventário</h3>
      {inv.length === 0 ? <p className="muted">Vazio. Busque abaixo para adicionar.</p> : (
        <div className="scroll-x">
          <table className="sheet-table inv-table">
            <thead><tr><th>Item</th><th className="num">Qtd.</th><th className="num">Peso [lb]</th><th><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>
              {inv.map((it, i) => {
                const w = carry?.itemWeights?.[i]
                const label = it.name ?? it.slug
                return (
                  <tr key={`${it.kind}-${it.slug}-${i}`}>
                    <td>
                      <EntryPeek kind={it.kind} slug={it.slug} label={label} />
                      {it.notes && <small className="muted"> — {it.notes}</small>}
                    </td>
                    <td className="num">
                      <span className="stepper inv-qty">
                        <button type="button" className="ghost" aria-label={`Menos ${label}`} disabled={it.qty <= 1}
                          onClick={() => update(i, (x) => ({ qty: Math.max(1, x.qty - 1) }))}><Minus size={14} aria-hidden /></button>
                        <strong>{it.qty}</strong>
                        <button type="button" className="ghost" aria-label={`Mais ${label}`}
                          onClick={() => update(i, (x) => ({ qty: x.qty + 1 }))}><Plus size={14} aria-hidden /></button>
                      </span>
                    </td>
                    <td className="num">{w != null ? <>{fmt(w)}<span className="inv-unit"> lb</span></> : '—'}</td>
                    <td className="inv-actions">
                      <button type="button" className={`small-btn ${it.equipped ? 'active' : 'ghost'}`} aria-pressed={it.equipped}
                        title={it.equipped ? 'Equipado — toque para guardar' : 'Equipar'} onClick={() => update(i, (x) => ({ equipped: !x.equipped }))}>
                        <Shield size={13} aria-hidden />{it.equipped ? 'equipado' : 'equipar'}
                      </button>
                      <button type="button" className="ghost small-btn icon-only" aria-label={`Tirar ${label}`}
                        onClick={() => confirm(`Tirar ${label} do inventário?`) && remove(i)}>
                        <Trash2 size={14} aria-hidden />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <AddItem onAdd={add} />
      <ErrorBox error={patch.error} />

      {carry && carry.capacity > 0 && (
        <div className="carry">
          <div className="carry-line">
            <span className="label">Carga</span>
            <span className="num">{fmt(carry.weight)} / {carry.capacity} lb</span>
            {over && <span className="warn"><TriangleAlert size={14} aria-hidden /> acima da capacidade</span>}
          </div>
          <div className={`meter ${over ? 'over' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={carry.capacity}
            aria-valuenow={carry.weight} aria-label="Peso carregado">
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <h3 className="label">Moedas</h3>
      <div className="stats coin-grid">
        {COINS.map(([k, label]) => {
          const v = c.sheet.currency[k] ?? 0
          // key com o valor: se o mestre (ou outra aba) mudar, o campo acompanha
          return <CoinField key={`${k}-${v}`} label={label} value={v}
            onCommit={(n) => patch.apply((sh) => ({ currency: { ...sh.currency, [k]: n } }))} />
        })}
      </div>
    </div>
  )
}

// Moeda: digita e salva ao sair do campo (ou Enter). Valor inválido volta ao anterior.
function CoinField({ label, value, onCommit }: { label: string; value: number; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  function commit() {
    const n = Math.floor(Number(text))
    if (text.trim() === '' || !Number.isFinite(n) || n < 0) return setText(String(value))
    if (n !== value) onCommit(n)
  }
  return (
    <label className="stat coin-field">
      <small>{label}</small>
      <input type="number" inputMode="numeric" min={0} value={text} aria-label={`Moedas ${label}`}
        onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
    </label>
  )
}

function AddItem({ onAdd }: { onAdd: (kind: Item['kind'], slug: string, name: string) => void }) {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Item['kind']>('equipment')
  const results = useCompendiumSearch({ kind, q, limit: 8 })
  return (
    <div className="inv-add">
      <div className="chips" role="tablist" aria-label="Tipo de item">
        {([['equipment', 'Equipamento'], ['magic-items', 'Item mágico']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? 'active' : ''} onClick={() => setKind(k)}>{l}</button>
        ))}
      </div>
      <label className="search-box">
        <Search size={16} aria-hidden />
        <input type="search" className="search" placeholder={kind === 'equipment' ? 'Adicionar item: corda, poção, espada…' : 'Adicionar item mágico…'}
          value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar item para adicionar" />
      </label>
      {q.trim() && (
        <ul className="plain results inv-results">
          {results.data?.items.length === 0 && <li className="muted">Nada com “{q}”.</li>}
          {results.data?.items.map((e) => (
            <li key={e.slug}>
              <button type="button" className="ghost" onClick={() => { onAdd(kind, e.slug, displayName(e)); setQ('') }}>
                <Plus size={14} aria-hidden />{displayName(e)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// História: leitura; "Editar" abre nome, alinhamento e os textos de uma vez.
export function StoryTab({ c }: { c: CharacterFull }) {
  const [editing, setEditing] = useState(false)
  const s = c.sheet
  if (editing) return <StoryForm c={c} onDone={() => setEditing(false)} />
  return (
    <div className="prose sheet-story">
      <div className="sheet-tab-head">
        <span className="muted">História e aparência todos veem; personalidade é só sua e do mestre.</span>
        <button type="button" className="small-btn" onClick={() => setEditing(true)}><Pencil size={14} aria-hidden />Editar</button>
      </div>
      {s.alignment && <><h3 className="label">Alinhamento</h3><p>{s.alignment}</p></>}
      <h3 className="label">História</h3><p className="pre">{s.story || '—'}</p>
      <h3 className="label">Aparência</h3><p className="pre">{s.appearance || '—'}</p>
      <h3 className="label">Personalidade</h3><p className="pre">{s.personality || '—'}</p>
    </div>
  )
}

function StoryForm({ c, onDone }: { c: CharacterFull; onDone: () => void }) {
  const patch = usePatchCharacter(c.id)
  const s = c.sheet
  const [d, setD] = useState({ name: c.name, alignment: s.alignment, story: s.story, appearance: s.appearance, personality: s.personality })
  const set = (k: keyof typeof d) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value })
  const dirty = d.name !== c.name || d.alignment !== s.alignment || d.story !== s.story || d.appearance !== s.appearance || d.personality !== s.personality
  async function save(e: React.FormEvent) {
    e.preventDefault()
    try {
      await patch.mutateAsync(d)
      onDone()
    } catch { /* ErrorBox mostra */ }
  }
  return (
    <form className="sheet-section sheet-edit" onSubmit={save}>
      <div className="row">
        <Field label="Nome"><input value={d.name} maxLength={60} required onChange={set('name')} /></Field>
        <Field label="Alinhamento"><input value={d.alignment} maxLength={40} placeholder="ex.: Caótico e bom" onChange={set('alignment')} /></Field>
      </div>
      <Field label="História" hint="todos veem"><textarea rows={8} value={d.story} onChange={set('story')} /></Field>
      <Field label="Aparência" hint="todos veem"><textarea rows={4} value={d.appearance} onChange={set('appearance')} /></Field>
      <Field label="Personalidade" hint="só você e o mestre"><textarea rows={4} value={d.personality} onChange={set('personality')} /></Field>
      <ErrorBox error={patch.error} />
      <div className="form-actions">
        <button type="button" className="ghost" onClick={() => (!dirty || confirm('Descartar as mudanças?')) && onDone()}>Cancelar</button>
        <button type="submit" className="primary" disabled={!dirty || patch.isPending}>{patch.isPending ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  )
}

// Notas: um bloco de notas sempre aberto; Salvar aparece quando muda.
export function NotesTab({ c }: { c: CharacterFull }) {
  // key: se as notas mudarem em outra aba, o rascunho recomeça do salvo
  return <NotesEditor key={c.sheet.notes} c={c} />
}

function NotesEditor({ c }: { c: CharacterFull }) {
  const patch = usePatchCharacter(c.id)
  const [text, setText] = useState(c.sheet.notes)
  const dirty = text !== c.sheet.notes
  return (
    <form className="sheet-section sheet-edit" onSubmit={(e) => { e.preventDefault(); patch.mutate({ notes: text }) }}>
      <Field label="Notas" hint="só você e o mestre veem">
        <textarea rows={12} value={text} placeholder="Nomes, pistas, dívidas, o que o taverneiro falou…" onChange={(e) => setText(e.target.value)} />
      </Field>
      <ErrorBox error={patch.error} />
      <div className="form-actions">
        {dirty ? (
          <>
            <button type="button" className="ghost" onClick={() => setText(c.sheet.notes)}>Desfazer</button>
            <button type="submit" className="primary" disabled={patch.isPending}>{patch.isPending ? 'Salvando…' : 'Salvar notas'}</button>
          </>
        ) : <span className="muted small-note">{c.sheet.notes ? 'Salvo.' : ''}</span>}
      </div>
    </form>
  )
}
