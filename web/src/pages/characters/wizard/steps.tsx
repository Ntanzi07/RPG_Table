// Os passos do criador guiado. Cada passo recebe a ficha em construção,
// um "set" para alterá-la e as opções que o backend calculou (builder).

import { useEntry, useKindList, useProgression } from '../../../api/hooks'
import type { Ability, BuilderOptions, CharacterFull, Computed, Item, PhotoChange, Pick, Ref, Sheet } from '../../../api/types'
import { GiTwoCoins } from 'react-icons/gi'
import { ItemTile } from '../../../components/ItemInfo'
import { EntryPeek } from '../../../components/compendium'
import { Desc, Field } from '../../../components/common'
import { ABILITIES, ABILITY_NAME_PT, ABILITY_PT, displayName, POINT_BUY_COST, signed, STANDARD_ARRAY } from '../../../lib/format'
import type { Selections } from './equipment'
import { ClassIcon } from '../../../components/ClassIcon'
import { PortraitPicker, type PortraitDraft } from '../../../components/PortraitPicker'
import { FeatureChoiceList, PickedSummary } from '../FeatureChoices'
import { choicesAt, choiceStep } from './flow'
import { SpellPicker } from '../SpellPicker'
import { FeatureDesc, ProgressionTable } from '../../../components/ProgressionTable'
import { armorLine, CLASS_INFO } from '../../../lib/classInfo'
import { ALIGNMENTS, BACKGROUND_INFO, findAlignment } from '../../../lib/originInfo'
import { fits, groupPicks } from './edit'
import { AbilityAdjust, ExtraProficiencies, ManualNumbers, OtherClasses } from './editSteps'
import { PHONE, useMedia } from '../../../lib/useMedia'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'

export type StepProps = {
  s: Sheet
  set: <K extends keyof Sheet>(k: K, v: Sheet[K]) => void
  opts?: BuilderOptions
  computed?: Computed
  editing?: boolean // ficha que já existe (ADR 0033): mostra também os ajustes à mão
}

// Cartões clicáveis para escolher uma entrada do compêndio.
export function ChoiceCards({ kind, value, onChange, filter, detail, wide }: {
  kind: string; value: string; onChange: (slug: string) => void
  filter?: (m: Record<string, unknown>) => boolean
  detail?: (m: Record<string, unknown>, slug: string) => ReactNode
  wide?: boolean // cartões com uma frase dentro
}) {
  const { data } = useKindList(kind)
  const items = (data?.items ?? []).filter((e) => !filter || filter(e.meta))
  if (data && items.length === 0) return <p className="muted">Nenhuma opção.</p>
  return (
    <div className={`choice-grid ${wide ? 'wide' : ''}`}>
      {items.map((e) => (
        <button key={e.slug} type="button" className={`choice ${value === e.slug ? 'active' : ''}`} aria-pressed={value === e.slug} onClick={() => onChange(e.slug)}>
          <strong>{displayName(e)}</strong>
          {detail && <small>{detail(e.meta, e.slug)}</small>}
        </button>
      ))}
    </div>
  )
}

// ---------- 1. Raça ----------
// Cada traço aparece com o que ele faz — da raça e, logo abaixo, da sub-raça.
type RaceData = {
  speed?: number; size?: string; size_description?: string; language_desc?: string; desc?: string | string[]
  ability_bonuses?: { ability_score: Ref; bonus: number }[]
  traits?: Ref[]; racial_traits?: Ref[]
}

export function RaceStep({ s, set, opts, computed }: StepProps) {
  const own = choicesAt('Raça', computed)
  const race = useEntry('races', s.race)
  const sub = useEntry('subraces', s.subrace)
  const d = race.data?.data as RaceData | undefined
  const sd = sub.data?.data as RaceData | undefined
  const ab = opts?.race.abilityBonus
  const chosen = s.choices.raceAbilities

  return (
    <>
      <ChoiceCards kind="races" value={s.race} detail={(m) => `${m.size} · ${m.speed} ft`}
        onChange={(v) => { set('race', v); set('subrace', ''); set('choices', { ...s.choices, raceAbilities: [] }) }} />
      {s.race && d && (
        <section className="lineage">
          <LineageHead title={race.data?.name ?? ''} kicker="Raça" bonuses={d.ability_bonuses}
            facts={[['Deslocamento', `${d.speed} ft`], ['Tamanho', d.size ?? '—']]} />
          <TraitGrid refs={d.traits} empty="Sem traços próprios." />
          {d.language_desc && <p className="muted lineage-note"><strong>Idiomas.</strong> {d.language_desc}</p>}
        </section>
      )}
      {s.race && (
        <>
          <h3>Sub-raça</h3>
          <ChoiceCards kind="subraces" value={s.subrace} onChange={(v) => set('subrace', v)} filter={(m) => m.raceSlug === s.race} />
          {s.subrace && sd && (
            <section className="lineage sub">
              <LineageHead title={sub.data?.name ?? ''} kicker="Sub-raça — soma com a raça" bonuses={sd.ability_bonuses}
                facts={sd.speed ? [['Deslocamento', `${sd.speed} ft`]] : []} />
              {sd.desc && <Desc value={sd.desc} />}
              <TraitGrid refs={sd.racial_traits} empty="Só os bônus acima." />
            </section>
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
          {own.length > 0 && <FeatureChoiceList list={own} s={s} set={set} computed={computed} />}
        </>
      )}
    </>
  )
}

function LineageHead({ title, kicker, bonuses, facts }: {
  title: string; kicker: string; bonuses?: RaceData['ability_bonuses']; facts: [string, string][]
}) {
  return (
    <header className="lineage-head">
      <div>
        <span className="label">{kicker}</span>
        <h3>{title}</h3>
      </div>
      <dl className="lineage-facts">
        {!!bonuses?.length && (
          <div><dt className="label">Atributos</dt><dd>{bonuses.map((b) => (
            <span key={b.ability_score.index} className="bonus-chip">{ABILITY_PT[b.ability_score.index as Ability] ?? b.ability_score.name} {signed(b.bonus)}</span>
          ))}</dd></div>
        )}
        {facts.map(([k, v]) => <div key={k}><dt className="label">{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </header>
  )
}

function TraitGrid({ refs, empty }: { refs?: Ref[]; empty: string }) {
  if (!refs?.length) return <p className="muted">{empty}</p>
  return <div className="trait-grid">{refs.map((r) => <TraitCard key={r.index} r={r} />)}</div>
}

// Um traço com a descrição (vem do compêndio; o cache do React Query evita buscar de novo).
function TraitCard({ r }: { r: Ref }) {
  const { data, isLoading } = useEntry('traits', r.index)
  return (
    <article className="trait-card">
      <h4>{r.name}</h4>
      {isLoading ? <p className="muted">…</p> : <Desc value={data?.data.desc} />}
    </article>
  )
}

// ---------- 2. Classe ----------
// Escolher a classe leva direto à subtela "Nível e subclasse" (onPicked): aqui os
// cartões ficam só para comparar e escolher. No celular os cartões são compactos (2 colunas,
// só ícone, nome e papel): tocar escolhe e abre o cartão; "Continuar" leva à subtela.
export function ClassStep({ s, set, onPicked }: StepProps & { onPicked: () => void }) {
  const cl = s.classes[0] ?? { class: '', subclass: '', level: 1 }
  const phone = useMedia(PHONE)
  return (
    <ClassCards value={cl.class} onContinue={onPicked} onChange={(v) => {
      if (v !== cl.class) {
        set('classes', [{ ...cl, class: v, subclass: '' }, ...s.classes.slice(1)]); set('skills', [])
        // as magias eram da classe antiga (com multiclasse não dá para saber de quem são: ficam)
        if (s.classes.length < 2) set('spells', [])
      }
      if (!phone) onPicked()
    }} />
  )
}

// ---------- 2b. Nível e subclasse (subtela da classe) ----------
// A subclasse só aparece quando o nível alcança o da escolha (1º, 2º ou 3º, conforme a
// classe). Começando no nível 1, a escolha fica para a tela de subir de nível.
export function ClassLevelStep({ s, set, opts, computed, editing, onChangeClass }: StepProps & { onChangeClass: () => void }) {
  const cl = s.classes[0] ?? { class: '', subclass: '', level: 1 }
  const update = (p: Partial<typeof cl>) => set('classes', [{ ...cl, ...p }, ...s.classes.slice(1)])
  const prog = useProgression(cl.class, cl.subclass)
  const { data: clsEntry } = useEntry('classes', cl.class, !!cl.class)
  const subLevel = prog.data?.class === cl.class ? prog.data.subclassLevel : undefined
  const canPickSub = subLevel !== undefined && cl.level >= subLevel

  if (!cl.class) {
    return (
      <div className="note">
        <p>Escolha uma classe primeiro.</p>
        <button type="button" onClick={onChangeClass}>Escolher classe</button>
      </div>
    )
  }

  function changeLevel(level: number) {
    const lv = Math.min(20, Math.max(1, level || 1))
    // abaixo do nível da subclasse, a escolha deixa de valer
    update({ level: lv, subclass: subLevel !== undefined && lv < subLevel ? '' : cl.subclass })
  }

  const info = CLASS_INFO[cl.class]
  return (
    <>
      <div className="chosen-class">
        <ClassIcon slug={cl.class} />
        <div>
          <span className="label">Classe escolhida</span>
          <strong>{clsEntry ? displayName(clsEntry) : cl.class}</strong>
          {info && <small className="muted">{info.role}</small>}
        </div>
        <button type="button" className="ghost" onClick={onChangeClass}>Trocar classe</button>
      </div>

      <div className="class-summary">
        <Field label="Nível" hint={editing ? 'nível nesta classe' : 'começando a campanha? nível 1'}>
          <div className="stepper">
            <button type="button" aria-label="Diminuir nível" disabled={cl.level <= 1} onClick={() => changeLevel(cl.level - 1)}>−</button>
            <input type="number" min={1} max={20} value={cl.level} aria-label="Nível" onChange={(e) => changeLevel(Number(e.target.value))} />
            <button type="button" aria-label="Aumentar nível" disabled={cl.level >= 20} onClick={() => changeLevel(cl.level + 1)}>+</button>
          </div>
        </Field>
        {opts && (
          <dl className="spec class-facts">
            <div><dt className="label">Dado de vida</dt><dd><strong>d{opts.class.hitDie}</strong></dd></div>
            <div><dt className="label">Salvaguardas</dt><dd><strong>{opts.class.saves.map((a) => ABILITY_PT[a]).join(' · ')}</strong></dd></div>
            <div><dt className="label">Subclasse [nível]</dt><dd><strong>{subLevel ?? '—'}</strong></dd></div>
          </dl>
        )}
      </div>

      {canPickSub ? (
        <>
          <h3>Subclasse</h3>
          <ChoiceCards kind="subclasses" value={cl.subclass} onChange={(v) => update({ subclass: v })}
            filter={(m) => m.classSlug === cl.class} />
          {cl.subclass && <EntryPeek kind="subclasses" slug={cl.subclass} label="ler a subclasse" />}
        </>
      ) : subLevel !== undefined && (
        <p className="note">A subclasse é escolhida no {subLevel}º nível — quando o personagem chegar lá, ao subir de nível.</p>
      )}

      {editing && <OtherClasses s={s} set={set} />}
      <LevelSummary cls={cl.class} subclass={cl.subclass} level={cl.level} computed={computed} />
      <ClassGives cls={cl.class} opts={opts} />
      <ProgressionTable cls={cl.class} subclass={cl.subclass} level={cl.level} />
      <p className="muted">Perícias e equipamento desta classe aparecem nos próximos passos.</p>
    </>
  )
}

// Cartões de classe: ícone, papel numa frase e os números que pesam na escolha.
function ClassCards({ value, onChange, onContinue }: { value: string; onChange: (slug: string) => void; onContinue: () => void }) {
  const { data } = useKindList('classes')
  return (
    <div className="class-grid" role="radiogroup" aria-label="Classe">
      {data?.items.flatMap((e) => {
        const m = e.meta
        const info = CLASS_INFO[e.slug]
        const saves = ((m.saves as string[] | undefined) ?? []).map((a) => ABILITY_PT[a.toLowerCase() as Ability] ?? a)
        const active = value === e.slug
        return [
          <button key={e.slug} type="button" role="radio" aria-checked={value === e.slug}
            className={`class-card ${value === e.slug ? 'active' : ''}`} onClick={() => onChange(e.slug)}>
            <span className="class-card-head">
              <ClassIcon slug={e.slug} />
              <strong>{displayName(e)}</strong>
            </span>
            {info && <span className="class-role">{info.role}</span>}
            <span className="class-facts-mini">
              {info && <span><span className="label">Principal</span>{info.primary.map((a) => ABILITY_PT[a]).join(' / ')}</span>}
              <span><span className="label">Vida</span>d{String(m.hitDie)}</span>
              <span><span className="label">Salvag.</span>{saves.join(' · ') || '—'}</span>
              <span><span className="label">Armadura</span>{armorLine(m.armor)}</span>
              {Boolean(m.spellcasting) && <span><span className="label">Magia</span>{ABILITY_PT[String(m.spellcasting).toLowerCase() as Ability] ?? String(m.spellcasting)}</span>}
            </span>
          </button>,
          // só aparece no celular (CSS): lá escolher não avança sozinho
          active && (
            <button key={`${e.slug}-go`} type="button" className="primary class-card-go" onClick={onContinue}>
              Continuar com {displayName(e)}<ArrowRight size={18} aria-hidden />
            </button>
          ),
        ]
      })}
    </div>
  )
}

// O que a classe dá de cara: vida, proficiências e quantas perícias escolher.
function ClassGives({ cls, opts }: { cls: string; opts?: BuilderOptions }) {
  const { data } = useEntry('classes', cls)
  const d = data?.data as { proficiencies?: Ref[] } | undefined
  const profs = d?.proficiencies ?? []
  const armor = profs.filter((p) => /armor|shield/i.test(p.index)).map((p) => p.name)
  const weapons = profs.filter((p) => /weapon|sword|bow|crossbow|dagger|dart|sling|club|mace|staff|spear|javelin|scimitar|sickle|rapier|hammer|axe/i.test(p.index) && !/armor/i.test(p.index)).map((p) => p.name)
  const tools = profs.filter((p) => !armor.includes(p.name) && !weapons.includes(p.name) && !p.index.startsWith('saving-throw')).map((p) => p.name)
  const skills = opts?.class.picks.find((p) => p.target === 'skills')
  const rows: [string, string][] = [
    ['Vida no 1º nível', opts ? `${opts.class.hitDie} + mod. de CON` : '—'],
    ['Vida por nível', opts ? `1d${opts.class.hitDie} (ou ${opts.class.hitDie / 2 + 1}) + CON` : '—'],
    ['Armaduras', armor.join(', ') || 'nenhuma'],
    ['Armas', weapons.join(', ') || '—'],
  ]
  if (tools.length) rows.push(['Ferramentas', tools.join(', ')])
  if (skills) rows.push(['Perícias', `escolha ${skills.choose} entre ${skills.options.length}`])
  return (
    <section className="class-gives">
      <h3 className="label">O que a classe dá</h3>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  )
}

// Resumo do nível escolhido: bônus de proficiência, as colunas da classe e o que
// entra NESTE nível (com a descrição aberta). O que veio antes fica numa linha só.
function LevelSummary({ cls, subclass, level, computed }: { cls: string; subclass: string; level: number; computed?: Computed }) {
  const { data } = useProgression(cls, subclass)
  if (!data || data.class !== cls) return null
  const row = data.levels.find((l) => l.level === level)
  if (!row) return null
  const earlier = data.levels.filter((l) => l.level < level).flatMap((l) => l.features)
    .filter((f) => !/ability score improvement/i.test(f.name))
  const cols = data.columns.filter((c) => !c.key.startsWith('spell_slots_level_') && row.values[c.key] && row.values[c.key] !== '0')
  const slots = data.columns.filter((c) => c.key.startsWith('spell_slots_level_') && Number(row.values[c.key]) > 0)
  return (
    <section className="level-summary">
      <header>
        <span className="label">Resumo</span>
        <h3>No {level}º nível</h3>
      </header>
      <dl className="spec level-summary-facts">
        <div><dt className="label">Proficiência</dt><dd><strong>+{row.profBonus}</strong></dd></div>
        {cols.map((c) => <div key={c.key}><dt className="label">{c.label}</dt><dd><strong>{row.values[c.key]}</strong></dd></div>)}
        {slots.length > 0 && (
          <div><dt className="label">Espaços de magia</dt><dd><strong>{slots.map((c) => `${row.values[c.key]}×${c.key.replace('spell_slots_level_', '')}º`).join(' ')}</strong></dd></div>
        )}
      </dl>
      {row.features.length > 0 ? (
        <>
          <p className="label">{level === 1 ? 'Você começa com' : 'Novo neste nível'}</p>
          <div className="level-one-list">
            {row.features.map((f) => (
              <article key={f.slug ?? f.name} className="card">
                <h4>{f.name}{f.subclass && <span className="badge">subclasse</span>}</h4>
                {computed && <PickedSummary list={computed.choices.filter((ch) => ch.class && ch.slug === f.slug)} stepOf={(ch) => choiceStep(ch, computed)} />}
                <FeatureDesc f={f} />
              </article>
            ))}
          </div>
        </>
      ) : <p className="muted">Nada novo neste nível além do que está acima.</p>}
      {earlier.length > 0 && (
        <p className="level-earlier"><span className="label">Já vem dos níveis anteriores</span>{[...new Set(earlier.map((f) => f.name))].join(' · ')}</p>
      )}
    </section>
  )
}

// ---------- 3. Atributos ----------
export function AbilityStep({ s, set, computed, editing }: StepProps) {
  const setAb = (a: Ability, v: number) => set('abilities', { ...s.abilities, [a]: v })
  const spent = ABILITIES.reduce((sum, a) => sum + (POINT_BUY_COST[s.abilities[a] ?? 8] ?? 0), 0)
  const used = ABILITIES.map((a) => s.abilities[a])

  function changeMethod(m: Sheet['abilityMethod']) {
    if (m === s.abilityMethod) return
    set('abilityMethod', m)
    if (editing && m === 'rolled') return // valores livres: parte dos que ele já tem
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
            <div key={a} className="ability ability-build" title={ABILITY_NAME_PT[a]}>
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
              {/* Embaixo do valor base: o bônus da raça e o resultado (valor final + modificador). */}
              <div className="ability-calc">
                <span className={c?.racial ? '' : 'muted'}>{c?.racial ? `${signed(c.racial)} raça` : 'sem bônus'}</span>
                {!!c?.adjust && <span>{signed(c.adjust)} ajuste</span>}
                {c && <span className="ability-total">= {c.score} <b>{signed(c.mod)}</b></span>}
              </div>
            </div>
          )
        })}
      </div>
      <StepChoices step="Atributos" title="Aumentos da classe" s={s} set={set} computed={computed} />
      {editing && <AbilityAdjust s={s} set={set} />}
    </>
  )
}

// ---------- 4. Antecedente ----------
type BackgroundData = {
  desc?: string | string[]; feature?: { name: string; desc?: string[] }
  starting_proficiencies?: Ref[]; language_options?: { choose: number }; proficiency_choices?: { choose: number; desc?: string }[]
  starting_equipment?: { quantity: number; equipment: Ref }[]; starting_equipment_options?: unknown[]
  starting_gold?: { quantity: number; unit: string }
}

export function BackgroundStep({ s, set }: StepProps) {
  return (
    <>
      <ChoiceCards wide kind="backgrounds" value={s.background} onChange={(v) => set('background', v)}
        detail={(m, slug) => (
          <>
            {BACKGROUND_INFO[slug] && <span className="choice-who">{BACKGROUND_INFO[slug].who}</span>}
            {((m.skills as string[] | undefined) ?? []).join(' · ')}
          </>
        )} />
      {s.background && <BackgroundDetails slug={s.background} />}
      <AlignmentPicker value={s.alignment} onChange={(v) => set('alignment', v)} />
    </>
  )
}

// O que o antecedente marcado dá: perícias, ferramentas, idiomas, itens e o recurso.
function BackgroundDetails({ slug }: { slug: string }) {
  const { data } = useEntry('backgrounds', slug)
  if (!data) return null
  const d = data.data as BackgroundData
  const info = BACKGROUND_INFO[slug]
  const profs = d.starting_proficiencies ?? []
  const skills = profs.filter((p) => p.index.startsWith('skill-')).map((p) => p.name.replace('Skill: ', ''))
  const tools = [
    ...profs.filter((p) => !p.index.startsWith('skill-')).map((p) => p.name),
    ...(d.proficiency_choices ?? []).map((p) => `${p.choose} à escolha${p.desc ? ` (${p.desc.replace(/^Choose one (type of )?/, '')})` : ''}`),
  ]
  const items = (d.starting_equipment ?? []).map((i) => (i.quantity > 1 ? `${i.quantity}× ${i.equipment.name}` : i.equipment.name))
  if (d.starting_equipment_options?.length) items.push(`${d.starting_equipment_options.length} à escolha`)
  if (d.starting_gold) items.push(`${d.starting_gold.quantity} ${d.starting_gold.unit}`)
  const rows: [string, string][] = [
    ['Perícias', skills.join(', ')],
    ['Ferramentas', tools.join(', ')],
    ['Idiomas', d.language_options ? `${d.language_options.choose} à escolha` : ''],
    ['Equipamento', items.join(', ')],
  ]
  return (
    <section className="class-gives bg-details">
      <h3 className="label">O que {displayName(data)} dá</h3>
      {!info && <Desc value={d.desc} />}
      <dl>{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {d.feature && (
        <article className="trait-card">
          <h4>{d.feature.name}</h4>
          {info && <p className="bg-perk">{info.perk}</p>}
          <Desc value={d.feature.desc} />
        </article>
      )}
    </section>
  )
}

// Tendência: grade 3 × 3 (linhas: bom, neutro, mau; colunas: leal, neutro, caótico).
function AlignmentPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const current = findAlignment(value)
  return (
    <fieldset className="alignment-picker">
      <legend>Tendência</legend>
      <p className="muted">Um guia para interpretar o personagem; não muda nenhum número. Leal segue regras, caótico segue a própria vontade. Bom pensa nos outros, mau pensa só em si.</p>
      <div className="alignment-grid">
        {ALIGNMENTS.map((a) => (
          <label key={a.slug} className={`option-card ${current === a ? 'active' : ''}`}>
            <input type="radio" name="alignment" checked={current === a} onChange={() => onChange(a.slug)} />
            <span><strong>{a.name}</strong><small className="option-desc">{a.desc}</small></span>
          </label>
        ))}
      </div>
      {value && (
        <p className="alignment-foot">
          {/* na ficha a tendência é texto livre: o que não está na grade aparece aqui */}
          {!current && <span>Na ficha está: <strong>{value}</strong></span>}
          <button type="button" className="small-btn" onClick={() => onChange('')}>Deixar sem tendência</button>
        </p>
      )}
    </fieldset>
  )
}

// ---------- 5. Perícias ----------
export function ChoicesStep({ s, set, opts, computed, editing }: StepProps) {
  if (!opts) return null
  const groups = groupPicks([
    ...opts.class.picks.map((pick) => ({ from: 'Classe', pick })),
    ...opts.race.picks.map((pick) => ({ from: 'Raça', pick })),
    ...opts.background.picks.map((pick) => ({ from: 'Antecedente', pick })),
  ])
  const valueOf = (t: Pick['target']) =>
    t === 'skills' ? s.skills : t === 'languages' ? s.choices.languages : s.choices.proficiencies
  const setValue = (t: Pick['target'], v: string[]) => {
    if (t === 'skills') set('skills', v)
    else if (t === 'languages') set('choices', { ...s.choices, languages: v })
    else set('choices', { ...s.choices, proficiencies: v })
  }

  return (
    <>
      {opts.grantedSkills.length > 0 && (
        <p>Já garantidas pela raça, antecedente ou subclasse: <strong>{opts.grantedSkills.join(', ')}</strong> — não gastam escolha.</p>
      )}
      {groups.length === 0 && <p className="muted">Nada para escolher com esta combinação.</p>}
      {groups.map((g) => {
        const current = valueOf(g.target)
        const isGranted = (slug: string) => g.target === 'skills' && opts.grantedSkills.includes(slug)
        const mine = g.options.map((o) => o.slug).filter((slug) => current.includes(slug) && !isGranted(slug))
        const title = g.picks.map((x) => `${x.from}: ${x.pick.desc}${g.picks.length > 1 ? ` (${x.pick.choose})` : ''}`).join(' + ')
        return (
          <fieldset key={title}>
            <legend>{title} — {mine.length}/{g.choose}</legend>
            <div className="columns">
              {g.options.map((o) => {
                const granted = isGranted(o.slug)
                const on = current.includes(o.slug) || granted
                return (
                  <label key={o.slug} className="inline">
                    <input type="checkbox" checked={on} disabled={granted || (!on && !fits(g, [...mine, o.slug]))}
                      onChange={() => setValue(g.target, toggle(current, o.slug))} />
                    {o.name}{granted && <small className="muted"> (já tem)</small>}
                  </label>
                )
              })}
            </div>
          </fieldset>
        )
      })}
      <StepChoices step="Perícias" title="Dos recursos da classe" s={s} set={set} computed={computed} />
      {editing && (
        <ExtraProficiencies valueOf={valueOf} setValue={setValue} granted={opts.grantedSkills}
          offered={(t, slug) => groups.some((g) => g.target === t && g.options.some((o) => o.slug === slug))} />
      )}
    </>
  )
}

// ---------- Escolhas ----------
export function ClassChoicesStep({ s, set, computed }: StepProps) {
  if (!computed) return <p className="muted">Calculando…</p>
  const list = choicesAt('Escolhas', computed)
  if (list.length === 0) return <p className="muted">Nada para escolher neste nível.</p>
  const later = computed.choices.filter((ch) => ch.class && choiceStep(ch, computed) !== 'Escolhas')
  return (
    <>
      <FeatureChoiceList list={list} s={s} set={set} computed={computed} />
      {later.length > 0 && (
        <p className="muted choices-later">
          Mais adiante: {[...new Set(later.map((ch) => `${ch.name} (em ${choiceStep(ch, computed)})`))].join(' · ')}
        </p>
      )}
    </>
  )
}

// As escolhas da classe que moram em outro passo (ver choiceStep em flow.ts).
function StepChoices({ step, title, ...p }: Omit<StepProps, 'opts' | 'editing'> & { step: string; title: string }) {
  const list = choicesAt(step, p.computed)
  if (list.length === 0) return null
  return (
    <section className="step-choices">
      <h3>{title}</h3>
      <FeatureChoiceList list={list} {...p} />
    </section>
  )
}

// ---------- 6. Equipamento ----------
// Em cima, a mochila como vai ficar; embaixo, cada "(a) ou (b)" em cartões.
// Todo item é um cartão que abre o que ele faz (dano, CA, propriedades, peso).
export function EquipmentStep({ opts, computed, sel, setSel, gold, inventory }: StepProps & {
  sel: Selections; setSel: (s: Selections) => void; gold: number; inventory: Item[]
}) {
  if (!opts) return null
  const attacks = computed?.attacks
  const groups: [string, string, BuilderOptions['class']['equipment']][] = [
    ['class', 'Da classe', opts.class.equipment],
    ['bg', 'Do antecedente', opts.background.equipment],
  ]
  return (
    <div className="equip-step">
      <section className="backpack" aria-label="Sua mochila">
        <div className="backpack-head">
          <h3 className="label">Sua mochila</h3>
          {gold > 0 && <span className="coin-chip"><GiTwoCoins aria-hidden />{gold} po</span>}
        </div>
        {inventory.length === 0 ? <p className="muted">Vazia — escolha abaixo.</p> : (
          <div className="item-grid">
            {inventory.map((it) => <ItemTile key={it.slug} slug={it.slug} name={it.name ?? it.slug} qty={it.qty} attacks={attacks} />)}
          </div>
        )}
      </section>

      {groups.map(([src, title, eq]) => (eq.fixed.length > 0 || eq.choices.length > 0) && (
        <section key={src} className="equip-group">
          <h3>{title}</h3>
          {eq.fixed.length > 0 && (
            <>
              <p className="label">Já vem com</p>
              <div className="item-grid compact">
                {eq.fixed.map((f) => <ItemTile key={f.slug} slug={f.slug} name={f.name} qty={f.qty} attacks={attacks} />)}
              </div>
            </>
          )}
          {eq.choices.map((ch, i) => {
            const key = `${src}-${i}`
            const cur = sel[key]
            return (
              <fieldset key={key} className="equip-choice">
                <legend>{ch.desc || 'Escolha uma opção'}</legend>
                <div className="alt-grid" role="radiogroup" aria-label={ch.desc || 'Escolha'}>
                  {ch.alternatives.map((alt, a) => {
                    const on = cur?.alt === a
                    return (
                      <div key={a} className={`alt-card ${on ? 'active' : ''}`}>
                        <label className="alt-card-head">
                          <input type="radio" name={key} checked={on} onChange={() => setSel({ ...sel, [key]: { alt: a, picks: {} } })} />
                          <span>{String.fromCharCode(97 + a)}) {alt.label}</span>
                        </label>
                        <div className="item-grid compact">
                          {alt.slots.map((slot, j) => slot.item
                            ? <ItemTile key={j} slug={slot.item.slug} name={slot.item.name} qty={slot.item.qty} attacks={attacks} />
                            : slot.pick && (
                              <div key={j} className="pick-slot">
                                {Array.from({ length: slot.pick.choose }, (_, n) => {
                                  const chosen = on ? cur.picks[j]?.[n] ?? '' : ''
                                  const opt = slot.pick!.options.find((o) => o.slug === chosen)
                                  return (
                                    <div key={n} className="pick-one">
                                      <select value={chosen} aria-label={slot.pick!.desc}
                                        onChange={(e) => {
                                          const base = on ? cur : { alt: a, picks: {} }
                                          const list = [...(base.picks[j] ?? [])]
                                          list[n] = e.target.value
                                          setSel({ ...sel, [key]: { ...base, picks: { ...base.picks, [j]: list } } })
                                        }}>
                                        <option value="">Escolher: {slot.pick!.desc}</option>
                                        {slot.pick!.options.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
                                      </select>
                                      {opt && <ItemTile slug={opt.slug} name={opt.name} attacks={attacks} />}
                                    </div>
                                  )
                                })}
                              </div>
                            ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </fieldset>
            )
          })}
        </section>
      ))}
    </div>
  )
}

// ---------- 7. Magias ----------
// Os limites (truques, conhecidas, preparadas) vêm do cálculo ao vivo do motor.
// Duas telas: Magias (círculo 1+) e a subtela Truques. O roteiro (flow.ts) já esconde
// a que não tem o que escolher; estes avisos são só para quem chegar por outro caminho.
export function SpellsStep({ s, set, computed, scope }: StepProps & { scope: 'cantrips' | 'leveled' }) {
  const sc = computed?.spellcasting[0]
  if (!computed) return <p className="muted">Calculando…</p>
  if (!sc || !sc.mode) return <p className="muted">Esta classe não conjura magias. Pode seguir para o próximo passo.</p>
  if (scope === 'leveled' && sc.maxLevel === 0) {
    return <p className="muted">{sc.class} ainda não tem magias de círculo neste nível — elas entram ao subir de nível.</p>
  }
  if (scope === 'cantrips' && sc.cantripsKnown === 0) return <p className="muted">{sc.class} não usa truques.</p>
  return (
    <>
      <SpellPicker sc={sc} scope={scope} spells={s.spells} resolved={computed.spells} onChange={(v) => set('spells', v)} />
      <StepChoices step={scope === 'leveled' ? 'Magias' : 'Truques'} title="Dos recursos da classe" s={s} set={set} computed={computed} />
    </>
  )
}

// ---------- 8. Detalhes ----------
// Retrato + nome + textos. O retrato sobe quando a ficha for criada (WizardPage.finish).
export function DetailsStep({ s, set, editing, hero, portrait, setPortrait }: StepProps & {
  hero?: CharacterFull // a ficha salva (edição): de lá vem o retrato atual
  portrait: PortraitDraft | null; setPortrait: (v: PhotoChange | null) => void
}) {
  return (
    <div className="details-step">
      <PortraitPicker name={s.name} src={hero?.photo} crop={hero?.photoCrop} draft={portrait} onPick={setPortrait} onReset={() => setPortrait(null)} />
      <div>
        <Field label="Nome do personagem"><input value={s.name} onChange={(e) => set('name', e.target.value)} maxLength={60} autoFocus={!editing} /></Field>
        <Field label="História (todos veem)"><textarea rows={6} value={s.story} onChange={(e) => set('story', e.target.value)} /></Field>
        <Field label="Aparência (todos veem)"><textarea rows={3} value={s.appearance} onChange={(e) => set('appearance', e.target.value)} /></Field>
        <Field label="Personalidade (só você e o mestre)"><textarea rows={3} value={s.personality} onChange={(e) => set('personality', e.target.value)} /></Field>
        {editing && <ManualNumbers s={s} set={set} />}
        {portrait && <p className="muted">O retrato é enviado quando você {editing ? 'salvar' : 'criar o personagem'}.</p>}
      </div>
    </div>
  )
}

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
}
