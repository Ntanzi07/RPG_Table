import { ArrowRight, ArrowUpCircle, Check } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../../api/client'
import { useCharacter, usePreview, useProgression, useSaveCharacter } from '../../api/hooks'
import { isFull, type Ability, type CharacterFull, type Computed, type Sheet } from '../../api/types'
import { ErrorBox, Loading } from '../../components/common'
import { FeatureDesc } from '../../components/ProgressionTable'
import { ABILITIES, ABILITY_NAME_PT, signed } from '../../lib/format'
import { SpellPicker } from './SpellPicker'
import { ChoiceCards } from './wizard/steps'

// /fichas/:id/subir-nivel — depois que o mestre sobe o nível pelo painel da sessão (ADR 0030):
// um relatório do que o personagem ganhou e SÓ as escolhas que o nível novo pede
// (subclasse, aumento de atributo, magias). Concluir grava a ficha e apaga o aviso.
export function LevelUpPage() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useCharacter(id)
  if (isLoading) return <Loading />
  if (error || !data) return <ErrorBox error={error} />
  if (!isFull(data)) return <p className="error">Só o dono da ficha e o mestre sobem o nível.</p>
  if (!data.session.levelUp) {
    return (
      <div className="page">
        <h1>Subir de nível</h1>
        <p className="muted">Nada pendente: o mestre ainda não subiu o nível de {data.name} (ou você já concluiu).</p>
        <Link className="button" to={`/fichas/${id}`}>Voltar para a ficha</Link>
      </div>
    )
  }
  return <LevelUp key={data.session.levelUp.to} c={data} />
}

function LevelUp({ c }: { c: CharacterFull }) {
  const note = c.session.levelUp!
  const [s, setS] = useState<Sheet>(c.sheet)
  const set = <K extends keyof Sheet>(k: K, v: Sheet[K]) => setS((p) => ({ ...p, [k]: v }))
  const idx = Math.max(0, s.classes.findIndex((x) => x.class === note.class))
  const cl = s.classes[idx]
  const gained = note.to - note.from
  const fromLevel = cl.level - gained

  // "antes": a mesma ficha com o nível de antes (para o relatório comparar)
  const beforeSheet: Sheet = { ...c.sheet, classes: c.sheet.classes.map((x, i) => (i === idx ? { ...x, level: fromLevel } : x)) }
  const before = usePreview(beforeSheet)
  const after = usePreview(s)
  const prog = useProgression(cl.class, cl.subclass)
  const save = useSaveCharacter(c.id)
  const nav = useNavigate()
  const [finishing, setFinishing] = useState(false)
  const [finishError, setFinishError] = useState<unknown>(null)

  const needsSub = !!prog.data && prog.data.subclassLevel <= cl.level && !c.sheet.classes[idx].subclass
  // Os níveis novos; se a subclasse entra agora (e era de um nível anterior), os recursos
  // dela desde aquele nível também são novidade.
  const levels = (prog.data?.class === cl.class ? prog.data.levels : [])
    .filter((l) => l.level <= cl.level)
    .map((l) => ({ ...l, features: l.features.filter((f) => l.level > fromLevel || (needsSub && f.subclass)) }))
    .filter((l) => l.features.length > 0)
  const features = levels.flatMap((l) => l.features)
  const asiCount = features.filter((f) => /ability score improvement/i.test(f.name)).length
  const sc = after.data?.spellcasting[0]
  const casts = !!sc?.mode && (sc.cantripsKnown > 0 || sc.maxLevel > 0)

  async function finish() {
    setFinishing(true)
    setFinishError(null)
    try {
      await save.mutateAsync(s)
      await api.patch(`/api/characters/${c.id}/session`, { levelUpSeen: true })
      nav(`/fichas/${c.id}`)
      window.scrollTo({ top: 0 })
    } catch (e) {
      setFinishError(e)
    } finally {
      setFinishing(false)
    }
  }

  return (
    <div className="page levelup-page">
      <Link className="back-link" to={`/fichas/${c.id}`}>← {c.name}</Link>
      <header className="levelup-hero">
        <ArrowUpCircle aria-hidden />
        <div>
          <span className="label">Subir de nível · {prog.data?.name ?? cl.class}</span>
          <h1>{c.name}: nível {note.from} <ArrowRight aria-hidden className="inline-arrow" /> {note.to}</h1>
        </div>
      </header>

      <section aria-labelledby="lu-report">
        <h2 id="lu-report">O que você ganhou</h2>
        <Report before={before.data} after={after.data} />
        {features.length > 0 ? (
          <div className="level-one-list">
            {levels.map((l) => l.features.map((f) => (
              <article key={`${l.level}-${f.slug ?? f.name}`} className="card">
                <h4>{f.name} <span className="badge">{l.level}º</span>{f.subclass && <span className="badge">subclasse</span>}</h4>
                <FeatureDesc f={f} />
              </article>
            )))}
          </div>
        ) : prog.data && <p className="muted">Nenhum recurso novo de classe neste nível — só os números acima.</p>}
      </section>

      {(needsSub || asiCount > 0 || casts) && <h2>Suas escolhas</h2>}

      {needsSub && (
        <section className="levelup-choice">
          <h3>Subclasse</h3>
          <p className="muted">No {prog.data!.subclassLevel}º nível a classe pede uma especialização.</p>
          <ChoiceCards kind="subclasses" value={cl.subclass}
            onChange={(v) => set('classes', s.classes.map((x, i) => (i === idx ? { ...x, subclass: v } : x)))}
            filter={(m) => m.classSlug === cl.class} />
        </section>
      )}

      {asiCount > 0 && (
        <AbilityIncrease count={asiCount} base={c.sheet.abilityAdjust} computed={after.data}
          onChange={(adj) => set('abilityAdjust', adj)} />
      )}

      {casts && sc && after.data && (
        <section className="levelup-choice">
          <h3>Magias</h3>
          <SpellPicker sc={sc} spells={s.spells} resolved={after.data.spells} onChange={(v) => set('spells', v)} />
        </section>
      )}

      <ErrorBox error={finishError} />
      <div className="levelup-finish">
        <Link className="button ghost" to={`/fichas/${c.id}`}>Depois</Link>
        <button type="button" className="primary" disabled={finishing || !after.data} onClick={finish}>
          <Check size={18} aria-hidden />{finishing ? 'Salvando…' : 'Concluir'}
        </button>
      </div>
    </div>
  )
}

// Antes → depois: os números que mudam ao subir (PV, proficiência, espaços, limites de magia).
function Report({ before, after }: { before?: Computed; after?: Computed }) {
  if (!before || !after) return <Loading text="Calculando…" />
  const rows: [string, string, string][] = []
  const add = (label: string, a: string | number, b: string | number) => { if (String(a) !== String(b)) rows.push([label, String(a), String(b)]) }
  add('PV máximos', before.hpMax, after.hpMax)
  add('Bônus de proficiência', signed(before.proficiencyBonus), signed(after.proficiencyBonus))
  add('Dados de vida', before.hitDice.join(' + '), after.hitDice.join(' + '))
  const b = before.spellcasting[0], a = after.spellcasting[0]
  if (a?.mode) {
    add('Truques', b?.cantripsKnown ?? 0, a.cantripsKnown)
    if (a.mode === 'prepared') add('Magias preparadas', b?.preparedMax ?? 0, a.preparedMax)
    else add(a.mode === 'spellbook' ? 'Magias no grimório' : 'Magias conhecidas', b?.spellsKnown ?? 0, a.spellsKnown)
    add('Círculo máximo', b?.maxLevel ? `${b.maxLevel}º` : '—', a.maxLevel ? `${a.maxLevel}º` : '—')
    const slots = (x?: typeof a) => Object.entries(x?.slots ?? {}).filter(([, n]) => n > 0).map(([l, n]) => `${n}×${l}º`).join(' ') || '—'
    add('Espaços de magia', slots(b), slots(a))
  }
  if (rows.length === 0) return <p className="muted">Os números continuam os mesmos.</p>
  return (
    <dl className="levelup-diff">
      {rows.map(([k, x, y]) => (
        <div key={k}><dt className="label">{k}</dt><dd><span className="muted">{x}</span><ArrowRight size={14} aria-hidden /><strong>{y}</strong></dd></div>
      ))}
    </dl>
  )
}

// Aumento de valor de atributo: a cada ASI, +2 num atributo ou +1 em dois (máx. 20).
// Guardado em abilityAdjust (o "ajuste" que já existe na ficha), por cima do que já havia.
function AbilityIncrease({ count, base, computed, onChange }: {
  count: number; base: Sheet['abilityAdjust']; computed?: Computed; onChange: (adj: Sheet['abilityAdjust']) => void
}) {
  const [picks, setPicks] = useState<(Ability | '')[]>(Array(count * 2).fill(''))
  function pick(i: number, a: Ability | '') {
    const next = picks.map((p, j) => (j === i ? a : p))
    setPicks(next)
    const adj = { ...base }
    for (const p of next) if (p) adj[p] = (adj[p] ?? 0) + 1
    onChange(adj)
  }
  const over = ABILITIES.filter((a) => (computed?.abilities[a]?.score ?? 0) > 20)
  return (
    <section className="levelup-choice">
      <h3>Aumento de atributo{count > 1 && ` (×${count})`}</h3>
      <p className="muted">Dois pontos: +1 em dois atributos, ou os dois no mesmo (+2). Nenhum passa de 20.</p>
      <div className="asi-picks">
        {picks.map((p, i) => (
          <label key={i} className="field">
            <span className="label">+1</span>
            <select value={p} onChange={(e) => pick(i, e.target.value as Ability | '')}>
              <option value="">— escolha —</option>
              {ABILITIES.map((a) => (
                <option key={a} value={a}>{ABILITY_NAME_PT[a]} ({computed?.abilities[a]?.score ?? '…'})</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {over.length > 0 && <p className="warn">Passou de 20: {over.map((a) => ABILITY_NAME_PT[a]).join(', ')}.</p>}
    </section>
  )
}
