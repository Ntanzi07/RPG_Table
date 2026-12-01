// Os passos do criador guiado. Cada passo recebe a ficha em construção,
// um "set" para alterá-la e as opções que o backend calculou (builder).

import { useEntry, useKindList } from '../../../api/hooks'
import type { Ability, BuilderOptions, Computed, Pick, Sheet } from '../../../api/types'
import { EntryPeek, RefList } from '../../../components/compendium'
import { Desc, Field } from '../../../components/common'
import { ABILITIES, ABILITY_NAME_PT, ABILITY_PT, displayName, POINT_BUY_COST, signed, STANDARD_ARRAY } from '../../../lib/format'
import type { Selections } from './equipment'

export type StepProps = {
  s: Sheet
  set: <K extends keyof Sheet>(k: K, v: Sheet[K]) => void
  opts?: BuilderOptions
  computed?: Computed
}

// Cartões clicáveis para escolher uma entrada do compêndio.
function ChoiceCards({ kind, value, onChange, filter, detail }: {
  kind: string; value: string; onChange: (slug: string) => void
  filter?: (m: Record<string, unknown>) => boolean
  detail?: (m: Record<string, unknown>) => string
}) {
  const { data } = useKindList(kind)
  const items = (data?.items ?? []).filter((e) => !filter || filter(e.meta))
  if (data && items.length === 0) return <p className="muted">Nenhuma opção.</p>
  return (
    <div className="choice-grid">
      {items.map((e) => (
        <button key={e.slug} type="button" className={`choice ${value === e.slug ? 'active' : ''}`} onClick={() => onChange(e.slug)}>
          <strong>{displayName(e)}</strong>
          {detail && <small>{detail(e.meta)}</small>}
        </button>
      ))}
    </div>
  )
}

// ---------- 1. Raça ----------
export function RaceStep({ s, set, opts }: StepProps) {
  const race = useEntry('races', s.race)
  const d = race.data?.data as Record<string, any> | undefined // eslint-disable-line @typescript-eslint/no-explicit-any
  const ab = opts?.race.abilityBonus
  const chosen = s.choices.raceAbilities

  return (
    <>
      <ChoiceCards kind="races" value={s.race} detail={(m) => `${m.size} · ${m.speed} ft`}
        onChange={(v) => { set('race', v); set('subrace', ''); set('choices', { ...s.choices, raceAbilities: [] }) }} />
      {s.race && (
        <>
          <h3>Sub-raça</h3>
          <ChoiceCards kind="subraces" value={s.subrace} onChange={(v) => set('subrace', v)} filter={(m) => m.raceSlug === s.race} />
          {d && (
            <div className="card">
              <p><strong>Bônus:</strong> {d.ability_bonuses?.map((b: any) => `${b.ability_score.name} ${signed(b.bonus)}`).join(', ') || '—'}</p>{/* eslint-disable-line @typescript-eslint/no-explicit-any */}
              <p><strong>Traços:</strong> <RefList refs={d.traits} /></p>
              <Desc value={d.size_description} />
            </div>
          )}
          {ab && (
            <div className="card">
              <h3>Bônus à sua escolha ({chosen.length}/{ab.choose})</h3>
              {ab.options.map((o) => (
                <label key={o.ability} className="inline">
                  <input type="checkbox" checked={chosen.includes(o.ability)}
                    disabled={!chosen.includes(o.ability) && chosen.length >= ab.choose}
                    onChange={() => set('choices', { ...s.choices, raceAbilities: toggle(chosen, o.ability) })} />
                  {ABILITY_PT[o.ability]} {signed(o.bonus)}
                </label>
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}

// ---------- 2. Classe ----------
export function ClassStep({ s, set, opts }: StepProps) {
  const cl = s.classes[0] ?? { class: '', subclass: '', level: 1 }
  const update = (p: Partial<typeof cl>) => set('classes', [{ ...cl, ...p }])
  return (
    <>
      <ChoiceCards kind="classes" value={cl.class} detail={(m) => `dado de vida d${m.hitDie}`}
        onChange={(v) => { update({ class: v, subclass: '' }); set('skills', []); set('inventory', []) }} />
      {cl.class && (
        <div className="row">
          <Field label="Nível" hint="começando a campanha? nível 1">
            <input type="number" min={1} max={20} value={cl.level} onChange={(e) => update({ level: Number(e.target.value) })} />
          </Field>
          <Field label="Subclasse" hint={`esta classe escolhe no ${SUBCLASS_LEVEL[cl.class] ?? 3}º nível`}>
            <select value={cl.subclass} onChange={(e) => update({ subclass: e.target.value })}>
              <option value="">— nenhuma ainda —</option>
              <SubclassOptions classSlug={cl.class} />
            </select>
            {cl.subclass && cl.level < (SUBCLASS_LEVEL[cl.class] ?? 3) && (
              <small className="warn">ainda não: no nível {cl.level} esta classe não tem subclasse</small>
            )}
            {cl.subclass && <EntryPeek kind="subclasses" slug={cl.subclass} label="ler a subclasse" />}
          </Field>
        </div>
      )}
      {opts && cl.class && (
        <div className="card">
          <p><strong>Dado de vida:</strong> d{opts.class.hitDie} · <strong>Salvaguardas:</strong> {opts.class.saves.map((a) => ABILITY_PT[a]).join(', ')}</p>
          <p className="muted">Perícias e equipamento desta classe aparecem nos próximos passos.</p>
          <EntryPeek kind="classes" slug={cl.class} label="ver detalhes da classe" />
        </div>
      )}
    </>
  )
}

// Em que nível cada classe escolhe a subclasse (Livro do Jogador 2014).
const SUBCLASS_LEVEL: Record<string, number> = { cleric: 1, sorcerer: 1, warlock: 1, druid: 2, wizard: 2 }

function SubclassOptions({ classSlug }: { classSlug: string }) {
  const { data } = useKindList('subclasses')
  return <>{data?.items.filter((e) => e.meta.classSlug === classSlug).map((e) => <option key={e.slug} value={e.slug}>{displayName(e)}</option>)}</>
}

// ---------- 3. Atributos ----------
export function AbilityStep({ s, set, computed }: StepProps) {
  const setAb = (a: Ability, v: number) => set('abilities', { ...s.abilities, [a]: v })
  const spent = ABILITIES.reduce((sum, a) => sum + (POINT_BUY_COST[s.abilities[a] ?? 8] ?? 0), 0)
  const used = ABILITIES.map((a) => s.abilities[a])

  function changeMethod(m: Sheet['abilityMethod']) {
    set('abilityMethod', m)
    // Cada método começa de um ponto que faz sentido.
    if (m === 'point-buy') set('abilities', { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 })
    if (m === 'standard-array') set('abilities', {})
    if (m === 'rolled') set('abilities', { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 })
  }

  return (
    <>
      <div className="chips">
        {([['point-buy', 'Compra de pontos'], ['standard-array', 'Conjunto padrão'], ['rolled', 'Rolei os dados']] as const).map(([m, label]) => (
          <button key={m} type="button" className={s.abilityMethod === m ? 'active' : ''} onClick={() => changeMethod(m)}>{label}</button>
        ))}
      </div>
      {s.abilityMethod === 'point-buy' && <p className={spent > 27 ? 'error' : ''}>Pontos: <strong>{27 - spent}</strong> restantes de 27 (valores de 8 a 15)</p>}
      {s.abilityMethod === 'standard-array' && <p>Distribua {STANDARD_ARRAY.join(', ')} — cada valor uma vez.</p>}
      {s.abilityMethod === 'rolled' && <p>Role 4d6 seis vezes na mesa, descarte o menor dado de cada, e digite.</p>}

      <div className="abilities">
        {ABILITIES.map((a) => {
          const v = s.abilities[a]
          const c = computed?.abilities[a]
          return (
            <div key={a} className="ability" title={ABILITY_NAME_PT[a]}>
              <small>{ABILITY_NAME_PT[a]}</small>
              {s.abilityMethod === 'point-buy' && (
                <div className="stepper">
                  <button type="button" disabled={(v ?? 8) <= 8} onClick={() => setAb(a, (v ?? 8) - 1)}>−</button>
                  <strong>{v ?? 8}</strong>
                  <button type="button" disabled={(v ?? 8) >= 15 || spent + (POINT_BUY_COST[(v ?? 8) + 1] - POINT_BUY_COST[v ?? 8]) > 27}
                    onClick={() => setAb(a, (v ?? 8) + 1)}>+</button>
                </div>
              )}
              {s.abilityMethod === 'standard-array' && (
                <select value={v ?? ''} onChange={(e) => setAb(a, Number(e.target.value))}>
                  <option value="">—</option>
                  {STANDARD_ARRAY.map((n) => (
                    <option key={n} value={n} disabled={used.includes(n) && v !== n}>{n}</option>
                  ))}
                </select>
              )}
              {s.abilityMethod === 'rolled' && (
                <input type="number" min={3} max={18} value={v ?? ''} onChange={(e) => setAb(a, Number(e.target.value))} />
              )}
              {c && <span>{c.racial ? `${signed(c.racial)} raça → ` : ''}<strong>{c.score}</strong> ({signed(c.mod)})</span>}
            </div>
          )
        })}
      </div>
    </>
  )
}

// ---------- 4. Antecedente ----------
export function BackgroundStep({ s, set }: StepProps) {
  return (
    <>
      <ChoiceCards kind="backgrounds" value={s.background} onChange={(v) => set('background', v)} />
      <p className="muted">O SRD só traz o Acólito. Outros antecedentes entram como conteúdo da mesa (Parte 8).</p>
      {s.background && <EntryPeek kind="backgrounds" slug={s.background} label="ver detalhes do antecedente" />}
      <Field label="Tendência">
        <select value={s.alignment} onChange={(e) => set('alignment', e.target.value)}>
          <option value="">—</option>
          <AlignmentOptions />
        </select>
      </Field>
    </>
  )
}

function AlignmentOptions() {
  const { data } = useKindList('alignments')
  return <>{data?.items.map((e) => <option key={e.slug} value={e.slug}>{displayName(e)}</option>)}</>
}

// ---------- 5. Perícias e escolhas ----------
export function ChoicesStep({ s, set, opts }: StepProps) {
  if (!opts) return null
  const picks: [string, Pick][] = [
    ...opts.class.picks.map((p) => ['Classe', p] as [string, Pick]),
    ...opts.race.picks.map((p) => ['Raça', p] as [string, Pick]),
    ...opts.background.picks.map((p) => ['Antecedente', p] as [string, Pick]),
  ]
  const valueOf = (p: Pick) =>
    p.target === 'skills' ? s.skills : p.target === 'languages' ? s.choices.languages : s.choices.proficiencies
  const setValue = (p: Pick, v: string[]) => {
    if (p.target === 'skills') set('skills', v)
    else if (p.target === 'languages') set('choices', { ...s.choices, languages: v })
    else set('choices', { ...s.choices, proficiencies: v })
  }

  return (
    <>
      {opts.grantedSkills.length > 0 && (
        <p>Já garantidas pela raça/antecedente: <strong>{opts.grantedSkills.join(', ')}</strong> — não gastam escolha.</p>
      )}
      {picks.length === 0 && <p className="muted">Nada para escolher com esta combinação.</p>}
      {picks.map(([from, p], i) => {
        const current = valueOf(p)
        const mine = p.options.filter((o) => current.includes(o.slug)).length
        return (
          <fieldset key={i}>
            <legend>{from}: {p.desc} — {mine}/{p.choose}</legend>
            <div className="columns">
              {p.options.map((o) => {
                const granted = p.target === 'skills' && opts.grantedSkills.includes(o.slug)
                const on = current.includes(o.slug) || granted
                return (
                  <label key={o.slug} className="inline">
                    <input type="checkbox" checked={on} disabled={granted || (!on && mine >= p.choose)}
                      onChange={() => setValue(p, toggle(current, o.slug))} />
                    {o.name}{granted && <small className="muted"> (já tem)</small>}
                  </label>
                )
              })}
            </div>
          </fieldset>
        )
      })}
    </>
  )
}

// ---------- 6. Equipamento ----------
export function EquipmentStep({ opts, sel, setSel, gold }: StepProps & {
  sel: Selections; setSel: (s: Selections) => void; gold: number
}) {
  if (!opts) return null
  const groups: [string, string, BuilderOptions['class']['equipment']][] = [
    ['class', 'Da classe', opts.class.equipment],
    ['bg', 'Do antecedente', opts.background.equipment],
  ]
  return (
    <>
      {groups.map(([src, title, eq]) => (
        <section key={src}>
          <h3>{title}</h3>
          {eq.fixed.length > 0 && <p>Garantido: {eq.fixed.map((f) => `${f.qty > 1 ? `${f.qty}× ` : ''}${f.name}`).join(', ')}</p>}
          {eq.choices.map((ch, i) => {
            const key = `${src}-${i}`
            const cur = sel[key]
            return (
              <fieldset key={key}>
                <legend>{ch.desc || 'Escolha'}</legend>
                {ch.alternatives.map((alt, a) => (
                  <div key={a}>
                    <label className="inline">
                      <input type="radio" name={key} checked={cur?.alt === a} onChange={() => setSel({ ...sel, [key]: { alt: a, picks: {} } })} />
                      {alt.label}
                    </label>
                    {cur?.alt === a && alt.slots.map((slot, j) => slot.pick && (
                      <div key={j} className="pick-row">
                        {Array.from({ length: slot.pick.choose }, (_, n) => (
                          <select key={n} value={cur.picks[j]?.[n] ?? ''} onChange={(e) => {
                            const list = [...(cur.picks[j] ?? [])]
                            list[n] = e.target.value
                            setSel({ ...sel, [key]: { ...cur, picks: { ...cur.picks, [j]: list } } })
                          }}>
                            <option value="">— {slot.pick!.desc} —</option>
                            {slot.pick!.options.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
                          </select>
                        ))}
                      </div>
                    ))}
                  </div>
                ))}
              </fieldset>
            )
          })}
        </section>
      ))}
      {gold > 0 && <p>💰 + {gold} po do antecedente</p>}
    </>
  )
}

// ---------- 7. Detalhes ----------
export function DetailsStep({ s, set }: StepProps) {
  return (
    <>
      <Field label="Nome do personagem"><input value={s.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
      <Field label="História (todos veem)"><textarea rows={6} value={s.story} onChange={(e) => set('story', e.target.value)} /></Field>
      <Field label="Aparência (todos veem)"><textarea rows={3} value={s.appearance} onChange={(e) => set('appearance', e.target.value)} /></Field>
      <Field label="Personalidade (só você e o mestre)"><textarea rows={3} value={s.personality} onChange={(e) => set('personality', e.target.value)} /></Field>
      <p className="muted">📷 A foto você coloca na ficha, depois de salvar.</p>
    </>
  )
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
}
