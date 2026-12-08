// Mostra o que o motor de regras calculou. Usado na ficha, no criador e no
// formulário livre. Padrão "ficha técnica" (DESIGN.md §3): rótulo mono + valor.

import { TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import type { Ability, Computed } from '../../api/types'
import { EntryPeek } from '../../components/compendium'
import { Warnings } from '../../components/common'
import { ABILITIES, ABILITY_NAME_PT, ABILITY_PT, signed } from '../../lib/format'

// Espaços de magia no padrão ficha técnica: um quadro por círculo, mais CD/ataque/truques.
// Mostra só círculos com espaço (no nível 1, normalmente só o 1º).
export function SpellSlots({ c }: { c: Computed }) {
  if (!c.spellcasting.length) return null
  return (
    <>
      {c.spellcasting.map((s) => {
        const slots = Object.entries(s.slots).filter(([, n]) => n > 0)
        return (
          <section key={s.class} className="spell-slots">
            <h3 className="label">Magia · {s.class} · {ABILITY_PT[s.ability]}</h3>
            <div className="stats">
              <div className="stat"><small>CD</small><strong>{s.saveDc}</strong></div>
              <div className="stat"><small>Ataque</small><strong>{signed(s.attackBonus)}</strong></div>
              <div className="stat"><small>Truques</small><strong>{s.cantripsKnown || '—'}</strong></div>
            </div>
            <h3 className="label">Espaços de magia</h3>
            {slots.length ? (
              <div className="stats slot-grid">
                {slots.map(([lvl, n]) => <div key={lvl} className="stat"><small>{lvl}º</small><strong>{n}</strong></div>)}
              </div>
            ) : <p className="muted">Nenhum espaço neste nível.</p>}
            {!!s.subclassSpells?.length && (
              <>
                <h3 className="label">Sempre com você</h3>
                <p className="ref-chips">
                  {s.subclassSpells.map((sp) => <Link key={sp.slug} to={`/compendio/spells/${sp.slug}`}>{sp.name}</Link>)}
                </p>
              </>
            )}
          </section>
        )
      })}
    </>
  )
}

// Atributos (modificador grande, valor embaixo) + números de combate.
export function CoreStats({ c, hpCurrent }: { c: Computed; hpCurrent?: number | null }) {
  return (
    <>
      <div className="abilities">
        {ABILITIES.map((a) => (
          <div key={a} className="ability" title={`${ABILITY_NAME_PT[a]}: base ${c.abilities[a].base} + raça ${c.abilities[a].racial} + ajuste ${c.abilities[a].adjust}`}>
            <small>{ABILITY_PT[a]}</small>
            <strong>{signed(c.abilities[a].mod)}</strong>
            <span>{c.abilities[a].score}</span>
          </div>
        ))}
      </div>
      <div className="stats">
        <Stat label="CA" value={c.ac} hint={c.acSource} />
        <Stat label="PV" value={hpCurrent != null ? `${hpCurrent}/${c.hpMax}` : c.hpMax} hint={c.hitDice.join(' + ')} />
        <Stat label="Iniciativa" value={signed(c.initiative)} />
        <Stat label="Deslocamento" value={`${c.speed} ft`} hint={`${(c.speed * 0.3).toFixed(1)} m`} />
        <Stat label="Proficiência" value={signed(c.proficiencyBonus)} />
        <Stat label="Percepção passiva" value={c.passivePerception} />
      </div>
    </>
  )
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="stat" title={hint}>
      <small>{label}</small>
      <strong>{value}</strong>
      {hint && <span>{hint}</span>}
    </div>
  )
}

// Marca de proficiência: quadrado cheio/vazio + texto para leitor de tela.
function Pip({ on, double }: { on: boolean; double?: boolean }) {
  const label = double ? 'especialização: dobro da proficiência' : on ? 'proficiente' : 'sem proficiência'
  return <span className={`pip ${on ? 'on' : ''} ${double ? 'double' : ''}`} role="img" aria-label={label} title={double ? label : undefined} />
}

export function SavesAndSkills({ c }: { c: Computed }) {
  return (
    <div className="sheet-cols">
      <section>
        <h3 className="label">Salvaguardas</h3>
        <ul className="check-list">
          {ABILITIES.map((a) => (
            <li key={a} className={c.saves[a].proficient ? 'prof' : ''}>
              <Pip on={c.saves[a].proficient} />
              <span className="check-name">{ABILITY_NAME_PT[a]}</span>
              <strong className="num">{signed(c.saves[a].mod)}</strong>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="label">Perícias</h3>
        <ul className="check-list two-cols">
          {c.skills.map((s) => (
            <li key={s.slug} className={s.proficient ? 'prof' : ''}>
              <Pip on={s.proficient} double={s.expertise} />
              <span className="check-name">{s.name} <span className="label">{ABILITY_PT[s.ability]}</span></span>
              <strong className="num">{signed(s.mod)}</strong>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export function Combat({ c }: { c: Computed }) {
  return (
    <div className="sheet-section">
      <h3 className="label">Ataques</h3>
      {c.attacks.length === 0 ? <p className="muted">Nenhuma arma equipada.</p> : (
        <div className="scroll-x">
          <table className="sheet-table">
            <thead><tr><th>Arma</th><th className="num">Acerto</th><th>Dano</th><th>Alcance</th><th>Propriedades</th></tr></thead>
            <tbody>
              {c.attacks.map((a, i) => (
                <tr key={i}>
                  <td>
                    <EntryPeek kind="equipment" slug={a.slug} label={a.name} />
                    {!a.proficient && (
                      <span className="warn inline-flag" title="Sem proficiência: não soma o bônus de proficiência no acerto">
                        <TriangleAlert size={14} aria-hidden /> sem proficiência
                      </span>
                    )}
                  </td>
                  <td className="num"><strong>{signed(a.attackBonus)}</strong></td>
                  <td>{a.damage} <span className="muted">{a.damageType}</span>{a.twoHanded && <small className="muted"> · 2 mãos {a.twoHanded}</small>}{a.note && <small className="muted attack-note">{a.note}</small>}</td>
                  <td>{a.range}</td>
                  <td><small className="muted">{a.properties.join(', ') || '—'}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <SpellSlots c={c} />
    </div>
  )
}

// Recursos agrupados pela origem (raça, classe, subclasse), na ordem em que aparecem.
export function FeaturesAndProfs({ c }: { c: Computed }) {
  const groups = new Map<string, Computed['features']>()
  for (const f of c.features) groups.set(f.from, [...(groups.get(f.from) ?? []), f])
  return (
    <div className="sheet-cols wide-left">
      <section>
        {[...groups].map(([from, list]) => (
          <div key={from} className="feature-group">
            <h3 className="label">{from}</h3>
            <ul className="plain feature-rows">
              {list.map((f, i) => (
                <li key={i}>
                  <span className="label">nív. {f.level}</span>
                  <EntryPeek kind={f.kind} slug={f.slug} label={f.name} desc={f.desc} />
                  {!!f.picks?.length && (
                    <div className="feature-picks">
                      {f.picks.map((p, j) => p.kind
                        ? <EntryPeek key={j} kind={p.kind} slug={p.slug} label={p.name} />
                        : <span key={j} className="badge">{ABILITY_NAME_PT[p.slug as Ability] ? `+1 ${ABILITY_NAME_PT[p.slug as Ability]}` : p.name}</span>)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {groups.size === 0 && <p className="muted">Nenhum recurso ainda.</p>}
      </section>
      <section>
        <h3 className="label">Proficiências</h3>
        <p className="chip-list">{c.proficiencies.length ? c.proficiencies.map((p) => <span key={p} className="badge">{p}</span>) : '—'}</p>
        <h3 className="label">Idiomas</h3>
        <p className="chip-list">{c.languages.length ? c.languages.map((l) => <span key={l} className="badge">{l}</span>) : '—'}</p>
      </section>
    </div>
  )
}

// O que ainda falta escolher (não é erro) e, à parte, o que está fora da regra.
// editTo: na ficha pronta, o caminho para ir escolher.
export function ComputedWarnings({ c, editTo }: { c: Computed; editTo?: string }) {
  const pending = c.choices.filter((ch) => !ch.done && !ch.optional)
  return (
    <>
      {pending.length > 0 && (
        <div className="note pending-choices">
          <span className="label">Falta escolher</span>
          <p>{pending.map((ch) => ch.name).join(' · ')}</p>
          {editTo && <Link to={editTo}>Escolher agora</Link>}
        </div>
      )}
      <Warnings items={c.warnings} />
    </>
  )
}
