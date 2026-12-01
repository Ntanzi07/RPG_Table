import { Link } from 'react-router'
// Mostra o que o motor de regras calculou. Usado na ficha e na
// pré-visualização do formulário.

import type { Computed, Sheet } from '../../api/types'
import { EntryPeek } from '../../components/compendium'
import { Warnings } from '../../components/common'
import { ABILITIES, ABILITY_PT, signed } from '../../lib/format'

export function CoreStats({ c, hpCurrent }: { c: Computed; hpCurrent?: number | null }) {
  return (
    <>
      <div className="abilities">
        {ABILITIES.map((a) => (
          <div key={a} className="ability" title={`base ${c.abilities[a].base} + raça ${c.abilities[a].racial} + ajuste ${c.abilities[a].adjust}`}>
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
      {hint && <span className="muted">{hint}</span>}
    </div>
  )
}

export function SavesAndSkills({ c }: { c: Computed }) {
  return (
    <div className="row">
      <div className="card">
        <h3>Salvaguardas</h3>
        <ul className="plain">
          {ABILITIES.map((a) => (
            <li key={a}>{c.saves[a].proficient ? '●' : '○'} {ABILITY_PT[a]} <strong>{signed(c.saves[a].mod)}</strong></li>
          ))}
        </ul>
      </div>
      <div className="card">
        <h3>Perícias</h3>
        <ul className="plain columns">
          {c.skills.map((s) => (
            <li key={s.slug}>
              {s.proficient ? '●' : '○'} <EntryPeek kind="skills" slug={s.slug} label={s.name} />{' '}
              <small className="muted">({ABILITY_PT[s.ability]})</small> <strong>{signed(s.mod)}</strong>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function Combat({ c }: { c: Computed }) {
  return (
    <div className="card">
      <h3>Ataques</h3>
      {c.attacks.length === 0 ? <p className="muted">Nenhuma arma equipada.</p> : (
        <div className="scroll-x"><table>
          <thead><tr><th>Arma</th><th>Acerto</th><th>Dano</th><th>Alcance</th><th>Propriedades</th></tr></thead>
          <tbody>
            {c.attacks.map((a, i) => (
              <tr key={i}>
                <td><EntryPeek kind="equipment" slug={a.slug} label={a.name} />{!a.proficient && ' ⚠'}</td>
                <td>{signed(a.attackBonus)}</td>
                <td>{a.damage} {a.damageType}{a.twoHanded && <small className="muted"> (2 mãos: {a.twoHanded})</small>}</td>
                <td>{a.range}</td>
                <td><small>{a.properties.join(', ')}</small></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {c.spellcasting.map((s) => (
        <div key={s.class}>
          <h3>Magia — {s.class}</h3>
          <p>
            Atributo {ABILITY_PT[s.ability]} · CD {s.saveDc} · ataque {signed(s.attackBonus)} · truques conhecidos {s.cantripsKnown}
          </p>
          <p>Espaços: {Object.entries(s.slots).map(([lvl, n]) => `${lvl}º: ${n}`).join(' · ') || '—'}</p>
          {!!s.subclassSpells?.length && (
            <p>Sempre preparadas (subclasse):{' '}
              {s.subclassSpells.map((sp, i) => (
                <span key={sp.slug}>{i > 0 && ', '}<Link to={`/compendio/spells/${sp.slug}`}>{sp.name}</Link></span>
              ))}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}

export function Inventory({ sheet }: { sheet: Sheet }) {
  return (
    <div className="card">
      <h3>Inventário</h3>
      {sheet.inventory.length === 0 ? <p className="muted">Vazio.</p> : (
        <ul className="plain">
          {sheet.inventory.map((it, i) => (
            <li key={i}>
              {it.equipped ? '🛡 ' : ''}{it.qty > 1 && `${it.qty}× `}
              <EntryPeek kind={it.kind} slug={it.slug} label={it.name ?? it.slug} />
              {it.notes && <small className="muted"> — {it.notes}</small>}
            </li>
          ))}
        </ul>
      )}
      <p className="muted">
        Moedas: {Object.entries(sheet.currency).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(' · ') || '—'}
      </p>
    </div>
  )
}

export function FeaturesAndProfs({ c }: { c: Computed }) {
  return (
    <div className="row">
      <div className="card">
        <h3>Recursos e traços</h3>
        <ul className="plain">
          {c.features.map((f, i) => (
            <li key={i}>
              <small className="muted">nv {f.level} · {f.from}</small>{' '}
              <EntryPeek kind={f.kind} slug={f.slug} label={f.name} />
            </li>
          ))}
        </ul>
      </div>
      <div className="card">
        <h3>Proficiências</h3>
        <p>{c.proficiencies.join(', ') || '—'}</p>
        <h3>Idiomas</h3>
        <p>{c.languages.join(', ') || '—'}</p>
      </div>
    </div>
  )
}

export function ComputedWarnings({ c }: { c: Computed }) {
  return <Warnings items={c.warnings} />
}
