// O que só aparece ao editar uma ficha que já existe (ADR 0033): outras classes, ajustes de
// atributo, proficiências fora da regra e números à mão. O motor avisa, não bloqueia (ADR 0013).
import { Minus, Plus, X } from 'lucide-react'
import { useKindList } from '../../../api/hooks'
import type { Pick, Sheet } from '../../../api/types'
import { Field } from '../../../components/common'
import { ABILITIES, ABILITY_NAME_PT, displayName, signed } from '../../../lib/format'

type Props = { s: Sheet; set: <K extends keyof Sheet>(k: K, v: Sheet[K]) => void }

// Multiclasse: a primeira classe tem os cartões; as outras, uma linha cada.
export function OtherClasses({ s, set }: Props) {
  const classes = useKindList('classes')
  const subclasses = useKindList('subclasses')
  const [first, ...others] = s.classes
  const save = (next: Sheet['classes']) => set('classes', [first, ...next])
  const update = (i: number, p: Partial<Sheet['classes'][number]>) => save(others.map((c, j) => (j === i ? { ...c, ...p } : c)))
  const taken = new Set(s.classes.map((c) => c.class))
  const free = classes.data?.items.find((e) => !taken.has(e.slug))
  return (
    <section className="edit-extra">
      <h3>Outras classes</h3>
      {others.length === 0 && <p className="muted">Nenhuma. Só para quem faz multiclasse.</p>}
      {others.map((c, i) => (
        <div key={i} className="other-class">
          <Field label="Classe">
            <select value={c.class} onChange={(e) => update(i, { class: e.target.value, subclass: '' })}>
              {classes.data?.items.map((e) => (
                <option key={e.slug} value={e.slug} disabled={e.slug !== c.class && taken.has(e.slug)}>{displayName(e)}</option>
              ))}
            </select>
          </Field>
          <Field label="Subclasse">
            <select value={c.subclass} onChange={(e) => update(i, { subclass: e.target.value })}>
              <option value="">—</option>
              {subclasses.data?.items.filter((e) => e.meta.classSlug === c.class).map((e) => (
                <option key={e.slug} value={e.slug}>{displayName(e)}</option>
              ))}
            </select>
          </Field>
          <Field label="Nível">
            <input type="number" min={1} max={20} value={c.level}
              onChange={(e) => update(i, { level: Math.min(20, Math.max(1, Math.floor(Number(e.target.value)) || 1)) })} />
          </Field>
          <button type="button" className="ghost icon" aria-label="Tirar esta classe" onClick={() => save(others.filter((_, j) => j !== i))}>
            <X size={16} aria-hidden />
          </button>
        </div>
      ))}
      <button type="button" disabled={!free} onClick={() => free && save([...others, { class: free.slug, subclass: '', level: 1 }])}>
        <Plus size={16} aria-hidden />Adicionar classe
      </button>
    </section>
  )
}

// abilityAdjust: o que o mestre der (os aumentos dos níveis 4, 8… são escolhas da classe).
export function AbilityAdjust({ s, set }: Props) {
  return (
    <section className="edit-extra">
      <h3>Ajustes</h3>
      <p className="muted">Itens mágicos e o que mais o mestre der. Os aumentos de nível ficam em “Aumentos da classe”, acima.</p>
      <div className="adjust-grid">
        {ABILITIES.map((a) => {
          const v = s.abilityAdjust[a] ?? 0
          const put = (n: number) => set('abilityAdjust', { ...s.abilityAdjust, [a]: n })
          return (
            <div key={a}>
              <span className="label">{ABILITY_NAME_PT[a]}</span>
              <span className="stepper">
                <button type="button" aria-label={`Menos ${ABILITY_NAME_PT[a]}`} disabled={v <= -10} onClick={() => put(v - 1)}><Minus size={14} aria-hidden /></button>
                <strong>{signed(v)}</strong>
                <button type="button" aria-label={`Mais ${ABILITY_NAME_PT[a]}`} disabled={v >= 10} onClick={() => put(v + 1)}><Plus size={14} aria-hidden /></button>
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// O que está na ficha mas a raça/classe/antecedente não oferecem (aprendeu no jogo, ou sobrou
// de uma classe antiga): dá para tirar e para pôr.
const KINDS: { target: Pick['target']; title: string }[] = [
  { target: 'skills', title: 'Perícias' },
  { target: 'languages', title: 'Idiomas' },
  { target: 'proficiencies', title: 'Armas, armaduras e ferramentas' },
]

export function ExtraProficiencies({ valueOf, setValue, granted, offered }: {
  valueOf: (t: Pick['target']) => string[]
  setValue: (t: Pick['target'], v: string[]) => void
  granted: string[]
  offered: (t: Pick['target'], slug: string) => boolean
}) {
  const skills = useKindList('skills').data
  const languages = useKindList('languages').data
  const proficiencies = useKindList('proficiencies').data
  const lists = { skills, languages, proficiencies }
  const isGranted = (t: Pick['target'], slug: string) => t === 'skills' && granted.includes(slug)
  const extras = KINDS.flatMap(({ target }) => valueOf(target)
    .filter((slug) => !offered(target, slug) && !isGranted(target, slug))
    .map((slug) => {
      const e = lists[target]?.items.find((x) => x.slug === slug)
      return { target, slug, name: e ? displayName(e) : slug }
    }))
  return (
    <section className="edit-extra">
      <h3>Fora da regra</h3>
      <p className="muted">O que ele aprendeu durante a campanha, além do que a classe, a raça e o antecedente dão.</p>
      {extras.length > 0 && (
        <div className="chips">
          {extras.map((x) => (
            <button key={`${x.target}/${x.slug}`} type="button" aria-label={`Tirar ${x.name}`}
              onClick={() => setValue(x.target, valueOf(x.target).filter((v) => v !== x.slug))}>
              {x.name} <X size={14} aria-hidden />
            </button>
          ))}
        </div>
      )}
      <Field label="Adicionar">
        <select value="" onChange={(e) => {
          const [target, slug] = e.target.value.split('/') as [Pick['target'], string]
          if (slug) setValue(target, [...valueOf(target), slug])
        }}>
          <option value="">Escolher…</option>
          {KINDS.map(({ target, title }) => (
            <optgroup key={target} label={title}>
              {lists[target]?.items
                .filter((e) => !valueOf(target).includes(e.slug) && !isGranted(target, e.slug) && !/^(skill|saving-throw)-/.test(e.slug))
                .map((e) => <option key={e.slug} value={`${target}/${e.slug}`}>{displayName(e)}</option>)}
            </optgroup>
          ))}
        </select>
      </Field>
    </section>
  )
}

export function ManualNumbers({ s, set }: Props) {
  const int = (v: string) => Math.floor(Number(v)) || 0
  return (
    <section className="edit-extra">
      <Field label="Notas" hint="só você e o mestre veem"><textarea rows={4} value={s.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      <h3>Números à mão</h3>
      <div className="adjust-grid">
        <Field label="Experiência [XP]"><input type="number" min={0} value={s.xp} onChange={(e) => set('xp', Math.max(0, int(e.target.value)))} /></Field>
        <Field label="PV máximos" hint="vazio = calculado">
          <input type="number" min={1} value={s.hpMaxOverride ?? ''}
            onChange={(e) => set('hpMaxOverride', e.target.value === '' ? null : Math.max(1, int(e.target.value)))} />
        </Field>
        <Field label="Bônus na CA" hint="além da armadura"><input type="number" value={s.acBonus} onChange={(e) => set('acBonus', int(e.target.value))} /></Field>
      </div>
    </section>
  )
}
