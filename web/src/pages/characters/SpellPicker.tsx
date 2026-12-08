import { BookMarked, Search } from 'lucide-react'
import { createElement, useState } from 'react'
import { useCompendiumSearch, useSourceTitle } from '../../api/hooks'
import type { EntrySummary, SpellOut, SpellRef, Spellcasting } from '../../api/types'
import { SpellDetails } from '../../components/SpellInfo'
import { schoolIcon } from '../../lib/spellInfo'
import { Loading } from '../../components/common'
import { displayName } from '../../lib/format'

// Escolha de magias (D4d), usada no criador e na ficha.
// O modo da classe decide o que o quadradinho de cada magia significa:
//  - known (bardo, feiticeiro, patrulheiro, bruxo): "conheço" (fica sempre disponível);
//  - prepared (clérigo, druida, paladino): "preparei hoje" (a lista inteira é dele);
//  - spellbook (mago): "está no grimório"; dentro do grimório, "preparada".
// Limites vêm do motor (rules/spells.go); passar do limite vira aviso, como no resto da ficha.
// scope: o criador separa em duas telas (só truques / só magias de círculo); a ficha usa tudo.
export function SpellPicker({ sc, spells, resolved, onChange, scope = 'all' }: {
  sc: Spellcasting
  scope?: 'all' | 'cantrips' | 'leveled'
  spells: SpellRef[]
  resolved: SpellOut[] // o que o motor já calculou (dá o círculo das magias escolhidas)
  onChange: (next: SpellRef[]) => void
}) {
  const [level, setLevel] = useState(scope === 'leveled' ? 1 : 0)
  const [q, setQ] = useState('')
  const sourceTitle = useSourceTitle()
  const res = useCompendiumSearch({
    kind: 'spells', q, // dos pacotes da campanha (ADR 0040)
    filters: { class: sc.list, level: String(level) }, limit: 200,
  })

  // Magias do patrono (bruxo) entram na lista dele; as que já são de bruxo não repetem.
  const found = res.data?.items ?? []
  const patron: EntrySummary[] = (sc.listSpells ?? [])
    .filter((x) => x.level === level && x.name.toLowerCase().includes(q.trim().toLowerCase()) && !found.some((e) => e.slug === x.slug))
    .map((x) => ({
      id: x.slug, kind: 'spells', slug: x.slug, name: x.name, namePt: null, source: 'srd-5.1',
      meta: { level: x.level, school: x.school, castingTime: x.castingTime, concentration: x.concentration, ritual: x.ritual, patron: true },
    }))
  const items = [...patron, ...found]

  const mine = new Map(spells.map((s) => [s.slug, s]))
  const subclass = new Set((sc.subclassSpells ?? []).map((s) => s.slug))
  // Círculo de cada escolhida: do motor; a recém-marcada (o motor ainda não respondeu)
  // vem da lista na tela; sem nenhum dos dois, conta como magia de círculo (não truque).
  const shown = new Map(items.map((e) => [e.slug, Number(e.meta.level ?? 0)]))
  const fromEngine = new Map(resolved.map((r) => [r.slug, r.level]))
  const levelOf = (slug: string) => fromEngine.get(slug) ?? shown.get(slug)
  const cantrips = spells.filter((s) => levelOf(s.slug) === 0 && !subclass.has(s.slug)).length
  const leveled = spells.filter((s) => (levelOf(s.slug) ?? 1) > 0 && !subclass.has(s.slug))
  const prepared = leveled.filter((s) => s.prepared).length
  const levels = Array.from({ length: sc.maxLevel + 1 }, (_, i) => i)
    .filter((l) => scope === 'all' || (scope === 'cantrips' ? l === 0 : l > 0))

  // limite do quadradinho principal neste círculo
  const full = level === 0
    ? cantrips >= sc.cantripsKnown
    : sc.mode === 'prepared' ? prepared >= sc.preparedMax : leveled.length >= sc.spellsKnown

  function toggle(e: EntrySummary) {
    if (mine.has(e.slug)) return onChange(spells.filter((s) => s.slug !== e.slug))
    // known/prepared: entra já disponível; grimório: entra só no livro
    onChange([...spells, { slug: e.slug, prepared: level === 0 || sc.mode !== 'spellbook' }])
  }
  const togglePrepared = (slug: string) =>
    onChange(spells.map((s) => (s.slug === slug ? { ...s, prepared: !s.prepared } : s)))

  return (
    <div className="spell-picker">
      <div className="spec spell-limits">
        {scope !== 'leveled' && <Limit label="Truques" n={cantrips} max={sc.cantripsKnown} />}
        {scope !== 'cantrips' && (
          <>
            {sc.mode === 'known' && <Limit label="Magias conhecidas" n={leveled.length} max={sc.spellsKnown} />}
            {sc.mode === 'spellbook' && <Limit label="No grimório" n={leveled.length} max={sc.spellsKnown} />}
            {sc.mode !== 'known' && <Limit label="Preparadas" n={prepared} max={sc.preparedMax} />}
            <div><span className="label">Círculo máx.</span><strong>{sc.maxLevel ? `${sc.maxLevel}º` : '—'}</strong></div>
          </>
        )}
      </div>
      <p className="muted small-note">{scope === 'cantrips' ? 'Truques não gastam espaço de magia: ficam sempre disponíveis.' : MODE_HINT[sc.mode] ?? ''}</p>

      <div className="spell-toolbar">
        {levels.length > 1 && <div className="chips" role="tablist" aria-label="Círculo">
          {levels.map((l) => (
            <button key={l} type="button" role="tab" aria-selected={level === l} className={level === l ? 'active' : ''} onClick={() => setLevel(l)}>
              {l === 0 ? 'Truques' : `${l}º`}
            </button>
          ))}
        </div>}
        <div className="search-box compact">
          <Search size={16} aria-hidden />
          <input type="search" className="search" placeholder="Buscar magia…" aria-label="Buscar magia" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {res.isLoading && <Loading />}
      {res.data && items.length === 0 && <p className="muted">Nenhuma magia de {sc.list} neste círculo{q && ' com esse nome'}.</p>}
      <ul className="spell-grid">
        {items.map((e) => {
          const pick = mine.get(e.slug)
          const fromSub = subclass.has(e.slug)
          const on = !!pick || fromSub
          const school = e.meta.school as string | undefined
          const tags = [e.meta.patron && 'do patrono', e.meta.castingTime, e.meta.concentration && 'concentração', e.meta.ritual && 'ritual', e.source !== 'srd-5.1' && sourceTitle(e.source)].filter(Boolean)
          return (
            <li key={e.source + e.slug} className={`spell-card ${on ? 'picked' : ''} ${!on && full ? 'locked' : ''}`}>
              <label className="spell-card-main">
                <input type="checkbox" checked={on} disabled={fromSub || (!pick && full)} onChange={() => toggle(e)} />
                <span className="spell-card-icon" aria-hidden>{createElement(schoolIcon(school))}</span>
                <span className="spell-card-text">
                  <strong>{displayName(e)}</strong>
                  <small>{[school, ...tags].join(' · ')}</small>
                </span>
              </label>
              <div className="spell-card-side">
                {fromSub && <span className="badge">já tem</span>}
                {sc.mode === 'spellbook' && level > 0 && pick && (
                  <button type="button" className={`toggle small ${pick.prepared ? 'active' : ''}`} aria-pressed={pick.prepared}
                    disabled={!pick.prepared && prepared >= sc.preparedMax} onClick={() => togglePrepared(e.slug)}>
                    <BookMarked size={14} aria-hidden />Preparada
                  </button>
                )}
                <SpellDetails slug={e.slug} name={displayName(e)} school={school} level={Number(e.meta.level ?? 0)} />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const MODE_HINT: Record<string, string> = {
  known: 'Você escolhe as magias que conhece; elas ficam sempre disponíveis.',
  prepared: 'Você conhece a lista inteira da classe e prepara algumas a cada descanso longo.',
  spellbook: 'Marque as magias do grimório e, delas, as preparadas para hoje.',
}

function Limit({ label, n, max }: { label: string; n: number; max: number }) {
  return (
    <div>
      <span className="label">{label}</span>
      <strong className={n > max ? 'warn' : ''}>{n}<span className="muted"> / {max}</span></strong>
    </div>
  )
}
