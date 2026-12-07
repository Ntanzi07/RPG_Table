// Inventário e moedas editáveis. Não sabe salvar: a ficha grava a cada clique (SheetNotebook)
// e a edição do personagem guarda até o "Salvar" (wizard).
import { Minus, Plus, Search, Shield, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useCompendiumSearch } from '../../api/hooks'
import type { Computed, Item, Sheet } from '../../api/types'
import { EntryPeek } from '../../components/compendium'
import { ErrorBox } from '../../components/common'
import { displayName } from '../../lib/format'

// Moedas na ordem do livro, com as siglas em português.
const COINS: [string, string][] = [['cp', 'PC'], ['sp', 'PP'], ['ep', 'PE'], ['gp', 'PO'], ['pp', 'PL']]
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

// editInv/editCoins recebem uma função: cada mudança parte da lista mais recente
// (cliques rápidos no + não se perdem).
export function InventoryEditor({ inventory: inv, currency, carry, editInv, editCoins, error }: {
  inventory: Item[]
  currency: Sheet['currency']
  carry?: Computed['carry']
  editInv: (fn: (cur: Item[]) => Item[]) => void
  editCoins: (fn: (cur: Sheet['currency']) => Sheet['currency']) => void
  error?: unknown
}) {
  const over = carry && carry.capacity > 0 && carry.weight > carry.capacity
  const pct = carry?.capacity ? Math.min(100, (carry.weight / carry.capacity) * 100) : 0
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
      <ErrorBox error={error} />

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
          const v = currency[k] ?? 0
          // key com o valor: se o mestre (ou outra aba) mudar, o campo acompanha
          return <CoinField key={`${k}-${v}`} label={label} value={v}
            onCommit={(n) => editCoins((cur) => ({ ...cur, [k]: n }))} />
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
