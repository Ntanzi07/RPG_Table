// O que os recursos da classe e da raça pedem para escolher (ADR 0038): inimigo favorito,
// estilo de luta, especialização, invocações, aumento de atributo… O motor diz o que falta
// (computed.choices); aqui só se marca. Usado no criador, na edição e ao subir de nível.
import { BookOpen, Check, Search } from 'lucide-react'
import { useState } from 'react'
import { useCompendiumSearch, useEntry, useKindList } from '../../api/hooks'
import type { Ability, Computed, FeatureChoice, Sheet } from '../../api/types'
import { Desc, Loading } from '../../components/common'
import { SpellDetails } from '../../components/SpellInfo'
import { featureHelp, optionHelp } from '../../lib/choiceHelp'
import { ABILITIES, ABILITY_NAME_PT, displayName } from '../../lib/format'

type Props = {
  s: Sheet
  set: <K extends keyof Sheet>(k: K, v: Sheet[K]) => void
  computed?: Computed
}
type OneProps = Props & { ch: FeatureChoice }

const FEAT = 'feat:'
const picksOf = (s: Sheet, key: string) => s.choices.features?.[key] ?? []

function useChoice({ s, set, ch }: OneProps) {
  const known = new Set(ch.options.map((o) => o.slug))
  // o que deixou de ser opção (magia que saiu do grimório) some na próxima mudança
  const mine = picksOf(s, ch.key).filter((p) => ch.spells || p.startsWith(FEAT) || known.has(p))
  const save = (v: string[]) => set('choices', { ...s.choices, features: { ...s.choices.features, [ch.key]: v } })
  return { mine, save }
}

export function FeatureChoiceList({ list, ...props }: Props & { list: FeatureChoice[] }) {
  return <div className="feature-choices">{list.map((ch) => <ChoiceBox key={ch.key} {...props} ch={ch} />)}</div>
}

function ChoiceBox(props: OneProps) {
  const { ch } = props
  const { mine } = useChoice(props)
  const feat = mine[0]?.startsWith(FEAT)
  const n = feat ? ch.choose : mine.filter(Boolean).length
  const help = featureHelp(ch)
  const [rules, setRules] = useState(false)
  return (
    <fieldset className="feature-choice">
      <legend>{ch.name}</legend>
      <p className="feature-choice-meta">
        <span className="label">{ch.from}{ch.class && ` · ${ch.level}º nível`}</span>
        <span className={`label count ${n >= ch.choose ? 'done' : ''}`}>
          {n >= ch.choose && <Check size={13} aria-hidden />}{ch.optional ? 'opcional' : `${n} de ${ch.choose}`}
        </span>
      </p>
      {help ? <p className="choice-help">{help}</p> : <FeatureText ch={ch} />}
      {ch.type === 'ability' ? <AbilityChoice {...props} />
        : ch.spells ? <SpellChoice {...props} />
          : ch.type === 'language' ? <SelectChoice {...props} />
            : <OptionChoice {...props} rules={rules} />}
      {help && ch.type !== 'humanoid' && ch.type !== 'language' && (
        <div className="choice-rules">
          <button type="button" className="small-btn" aria-expanded={rules} onClick={() => setRules(!rules)}>
            <BookOpen size={14} aria-hidden />{rules ? 'Esconder a regra' : 'Ver a regra completa'}
          </button>
          {rules && <FeatureText ch={ch} />}
        </div>
      )}
    </fieldset>
  )
}

// O texto do recurso no compêndio. Nas subclasses do pacote ele fica dentro da entrada dela.
type TextData = { desc?: string | string[]; features?: { desc?: string | string[]; choices?: { key: string }[] }[] }
function FeatureText({ ch }: { ch: FeatureChoice }) {
  const { data } = useEntry(ch.kind, ch.slug)
  const d = data?.data as TextData | undefined
  const desc = ch.kind === 'subclasses'
    ? d?.features?.find((f) => f.choices?.some((x) => ch.key === `${ch.slug}/${x.key}`))?.desc
    : d?.desc
  return desc ? <div className="choice-help"><Desc value={desc} /></div> : null
}

// Cartões: nome, o que muda e, se não dá para marcar, o motivo. rules = mostra também o
// texto do compêndio; sem resumo nosso, ele já aparece direto.
function OptionChoice(props: OneProps & { rules: boolean }) {
  const { ch } = props
  const { mine, save } = useChoice(props)
  const single = ch.choose === 1
  const full = mine.length >= ch.choose
  if (ch.options.length === 0) {
    return <p className="muted">{ch.type === 'expertise' ? 'Escolha as perícias primeiro: a especialização sai delas.'
      : ch.type === 'spell' ? 'Ponha no grimório as magias deste círculo primeiro: a escolha sai dele.' : 'Nenhuma opção.'}</p>
  }
  const toggle = (slug: string) => save(mine.includes(slug) ? mine.filter((x) => x !== slug) : single ? [slug] : [...mine, slug])
  return (
    <div className={`option-grid ${ch.options.some((o) => o.desc || optionHelp(ch, o.slug)) ? '' : 'short'}`}>
      {ch.options.map((o) => {
        const on = mine.includes(o.slug)
        const help = optionHelp(ch, o.slug)
        return (
          <label key={o.slug} className={`option-card ${on ? 'active' : ''} ${o.blocked ? 'blocked' : ''}`}>
            <input type={single ? 'radio' : 'checkbox'} name={ch.key} checked={on}
              disabled={!on && (!!o.blocked || (!single && full))} onChange={() => toggle(o.slug)} />
            <span>
              <strong>{o.name}</strong>
              {o.blocked && <small className={on ? 'warn' : 'muted'}>{o.blocked}</small>}
              {help && <small className="option-what">{help.what}</small>}
              {help?.tip && <small className="option-desc">{help.tip}</small>}
              {o.desc && (!help || props.rules) && <small className="option-desc">{o.desc}</small>}
            </span>
          </label>
        )
      })}
    </div>
  )
}

// Um select por vaga: idiomas.
function SelectChoice(props: OneProps) {
  const { ch } = props
  const { mine, save } = useChoice(props)
  return (
      <div className="asi-picks">
        {Array.from({ length: ch.choose }, (_, i) => (
          <select key={i} aria-label={ch.choose > 1 ? `${ch.name}, ${i + 1} de ${ch.choose}` : ch.name} value={mine[i] ?? ''}
            onChange={(e) => {
              const next = [...mine]
              if (e.target.value) next[i] = e.target.value
              else next.splice(i, 1)
              save(next.filter(Boolean))
            }}>
            <option value="">{ch.optional ? 'Nenhum' : 'Escolher…'}</option>
            {ch.options.map((o) => (
              <option key={o.slug} value={o.slug} disabled={mine[i] !== o.slug && (!!o.blocked || mine.includes(o.slug))}>
                {o.name}{o.blocked && ` (${o.blocked})`}
              </option>
            ))}
          </select>
        ))}
      </div>
  )
}

// Aumento de atributo: dois pontos (+1 em dois, ou +2 num só) ou um talento.
function AbilityChoice(props: OneProps) {
  const { computed, ch } = props
  const { mine, save } = useChoice(props)
  const feats = useKindList('feats').data?.items ?? []
  const [wantsFeat, setWantsFeat] = useState(!!mine[0]?.startsWith(FEAT))
  const abilities = mine.filter((p) => !p.startsWith(FEAT))
  const over = ABILITIES.filter((a) => abilities.includes(a) && (computed?.abilities[a]?.score ?? 0) > 20)
  return (
    <>
      {feats.length > 0 && (
        <div className="chips">
          <button type="button" aria-pressed={!wantsFeat} className={wantsFeat ? '' : 'active'} onClick={() => { setWantsFeat(false); if (wantsFeat) save([]) }}>Atributos</button>
          <button type="button" aria-pressed={wantsFeat} className={wantsFeat ? 'active' : ''} onClick={() => { setWantsFeat(true); if (!wantsFeat) save([]) }}>Talento</button>
        </div>
      )}
      {wantsFeat ? (
        <>
          <select aria-label={`${ch.name}: talento`} value={mine[0] ?? ''} onChange={(e) => save(e.target.value ? [e.target.value] : [])}>
            <option value="">Escolher…</option>
            {feats.map((f) => <option key={f.source + f.slug} value={FEAT + f.slug}>{displayName(f)}</option>)}
          </select>
          <FeatText slug={mine[0]?.startsWith(FEAT) ? mine[0].slice(FEAT.length) : ''} />
        </>
      ) : (
        <div className="asi-picks">
          {[0, 1].map((i) => (
            <label key={i} className="field">
              <span className="label">+1</span>
              <select value={abilities[i] ?? ''} onChange={(e) => {
                const next = [...abilities]
                if (e.target.value) next[i] = e.target.value
                else next.splice(i, 1)
                save(next.filter(Boolean))
              }}>
                <option value="">Escolher…</option>
                {ABILITIES.map((a) => <option key={a} value={a}>{ABILITY_NAME_PT[a]} ({computed?.abilities[a]?.score ?? '…'})</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
      {over.length > 0 && <p className="warn">Passou de 20: {over.map((a: Ability) => ABILITY_NAME_PT[a]).join(', ')}.</p>}
    </>
  )
}

function FeatText({ slug }: { slug: string }) {
  const { data } = useEntry('feats', slug)
  const desc = slug ? (data?.data.desc as string[] | undefined) : undefined
  return desc ? <p className="muted small-note option-desc">{desc.join('\n')}</p> : null
}

// Magias que vêm de um recurso (segredos mágicos, arcano místico, Pacto do Tomo).
function SpellChoice(props: OneProps) {
  const { ch } = props
  const f = ch.spells!
  const { mine, save } = useChoice(props)
  const [level, setLevel] = useState(f.min)
  const [q, setQ] = useState('')
  const res = useCompendiumSearch({
    kind: 'spells', q, limit: 200,
    filters: { level: String(level), class: f.class && f.class[0].toUpperCase() + f.class.slice(1) },
  })
  const nameOf = (slug: string) => ch.picked.find((p) => p.slug === slug)?.name ?? res.data?.items.find((e) => e.slug === slug)?.name ?? slug
  const full = mine.length >= ch.choose
  return (
    <>
      {mine.length > 0 && (
        <div className="chips">
          {mine.map((p) => <button key={p} type="button" className="active" aria-label={`Tirar ${nameOf(p)}`} onClick={() => save(mine.filter((x) => x !== p))}>{nameOf(p)} ×</button>)}
        </div>
      )}
      <div className="spell-toolbar">
        {f.max > f.min && (
          <div className="chips" aria-label="Círculo">
            {Array.from({ length: f.max - f.min + 1 }, (_, i) => f.min + i).map((l) => (
              <button key={l} type="button" aria-pressed={l === level} className={l === level ? 'active' : ''} onClick={() => setLevel(l)}>{l === 0 ? 'Truques' : `${l}º`}</button>
            ))}
          </div>
        )}
        <div className="search-box compact">
          <Search size={16} aria-hidden />
          <input type="search" className="search" placeholder="Buscar magia…" aria-label={`${ch.name}: buscar magia`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {res.isLoading && <Loading />}
      <div className="option-grid short scroll">
        {res.data?.items.map((e) => {
          const on = mine.includes(e.slug)
          return (
            <div key={e.slug} className={`option-card ${on ? 'active' : ''}`}>
              <label>
                <input type="checkbox" checked={on} disabled={!on && full && ch.choose > 1}
                  onChange={() => save(on ? mine.filter((x) => x !== e.slug) : ch.choose === 1 ? [e.slug] : [...mine, e.slug])} />
                <strong>{displayName(e)}</strong>
              </label>
              <SpellDetails slug={e.slug} name={displayName(e)} school={e.meta.school as string | undefined} level={level} />
            </div>
          )
        })}
      </div>
    </>
  )
}

// No resumo do nível só se LÊ o que foi escolhido: escolher é num lugar só (ADR 0045).
export function PickedSummary({ list, stepOf }: { list: FeatureChoice[]; stepOf: (ch: FeatureChoice) => string }) {
  const picked = list.flatMap((ch) => ch.picked.map((p) => p.name))
  const open = [...new Set(list.filter((ch) => !ch.done && !ch.optional).map(stepOf))]
  if (picked.length === 0 && open.length === 0) return null
  return (
    <p className="picked-summary small-note">
      {picked.length > 0 && <span><span className="label">Sua escolha</span> {picked.join(', ')}</span>}
      {open.length > 0 && <span className="muted">Você escolhe em {open.map((x) => `“${x}”`).join(' e ')}.</span>}
    </p>
  )
}
