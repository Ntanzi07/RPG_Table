import { BookMarked, Pencil } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { usePreview, useSaveCharacter } from '../../api/hooks'
import type { CharacterFull, SpellOut, SpellRef } from '../../api/types'
import { EntryPeek } from '../../components/compendium'
import { ErrorBox, Warnings } from '../../components/common'
import { SpellPicker } from './SpellPicker'

// Aba "Magias" da ficha (D4d): lista por círculo e, para dono/mestre, edição
// com o mesmo seletor do criador. Salvar grava a ficha inteira (PUT), como o "Editar".
export function SpellsTab({ c }: { c: CharacterFull }) {
  const [editing, setEditing] = useState(false)
  const sc = c.computed.spellcasting[0]

  if (editing && sc) return <SpellEditor c={c} onDone={() => setEditing(false)} />

  const groups = groupByLevel(c.computed.spells)
  const always = sc?.subclassSpells ?? []
  return (
    <div className="sheet-section">
      <div className="spells-head">
        <h3 className="label">Magias</h3>
        {c.canEdit && sc?.mode && (
          <button type="button" onClick={() => setEditing(true)}><Pencil size={15} aria-hidden />Editar magias</button>
        )}
      </div>
      {groups.length === 0 && always.length === 0 && (
        <p className="muted">{sc?.mode ? 'Nenhuma magia escolhida ainda.' : 'Esta ficha não conjura magias.'}</p>
      )}
      {groups.map(([lvl, list]) => (
        <section key={lvl} className="spell-group">
          <h4 className="label">{lvl === 0 ? 'Truques' : `${lvl}º círculo`}</h4>
          <ul className="spell-rows">
            {list.map((s) => (
              <li key={s.slug} className={s.prepared || sc?.mode === 'known' ? '' : 'unprepared'}>
                <span className="spell-name">
                  <EntryPeek kind="spells" slug={s.slug} label={s.name} />
                </span>
                <span className="entry-meta">{[s.school, s.castingTime, s.range].filter(Boolean).join(' · ')}</span>
                <span className="spell-tags">
                  {s.concentration && <span className="badge">conc.</span>}
                  {s.ritual && <span className="badge">ritual</span>}
                  {s.level > 0 && sc?.mode && sc.mode !== 'known' && (
                    s.prepared ? <span className="badge"><BookMarked size={11} aria-hidden />preparada</span> : <span className="muted small-note">no grimório</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {always.length > 0 && (
        <section className="spell-group">
          <h4 className="label">Sempre preparadas (subclasse)</h4>
          <p className="ref-chips">{always.map((s) => <EntryPeek key={s.slug} kind="spells" slug={s.slug} label={s.name} />)}</p>
        </section>
      )}
    </div>
  )
}

function groupByLevel(spells: SpellOut[]): [number, SpellOut[]][] {
  const m = new Map<number, SpellOut[]>()
  for (const s of spells) m.set(s.level, [...(m.get(s.level) ?? []), s])
  return [...m].sort(([a], [b]) => a - b).map(([l, list]) => [l, list.sort((x, y) => x.name.localeCompare(y.name))])
}

// Edição: rascunho local + cálculo ao vivo (limites e avisos), salvar = PUT da ficha.
function SpellEditor({ c, onDone }: { c: CharacterFull; onDone: () => void }) {
  const [spells, setSpells] = useState<SpellRef[]>(c.sheet.spells)
  // useMemo: um objeto novo a cada render faria o debounce disparar sem parar
  const next = useMemo(() => ({ ...c.sheet, spells }), [c.sheet, spells])
  const draft = useDebounced(next, 250)
  const preview = usePreview(draft)
  const computed = preview.data ?? c.computed
  const sc = computed.spellcasting[0]
  const save = useSaveCharacter(c.id)

  return (
    <div className="sheet-section">
      <div className="spells-head">
        <h3 className="label">Editar magias</h3>
        <div className="actions">
          <button type="button" className="ghost" onClick={onDone}>Cancelar</button>
          <button type="button" className="primary" disabled={save.isPending}
            onClick={() => save.mutate(next, { onSuccess: onDone })}>Salvar magias</button>
        </div>
      </div>
      <ErrorBox error={save.error} />
      <Warnings items={computed.warnings.filter((w) => /magia|truque|círculo|grimório|lista/i.test(w))} />
      {sc && <SpellPicker sc={sc} spells={spells} resolved={computed.spells} onChange={setSpells} />}
    </div>
  )
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
