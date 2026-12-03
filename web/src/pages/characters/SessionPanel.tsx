import { Heart, HeartCrack, Moon, ShieldPlus, Skull, Sparkles, Sunrise, Swords } from 'lucide-react'
import { useState } from 'react'
import { useSessionAction } from '../../api/hooks'
import type { CharacterFull, SessionOp } from '../../api/types'
import { ErrorBox } from '../../components/common'

// Condições do SRD (mesma lista do backend, rules.Conditions). Nomes em inglês,
// como o resto do conteúdo do jogo (ADR 0026).
const CONDITIONS = [
  'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
]
const title = (slug: string) => slug[0].toUpperCase() + slug.slice(1)

// Painel "Na mesa": o que muda durante a sessão, sem passar pelo "Editar".
// Cada clique vira um PATCH; o servidor aplica a regra e devolve a ficha nova.
export function SessionPanel({ c }: { c: CharacterFull }) {
  const act = useSessionAction(c.id)
  const send = (op: SessionOp) => act.mutate(op)
  const [resting, setResting] = useState(false)
  const se = c.session
  const max = c.computed.hpMax
  const hp = c.sheet.hpCurrent ?? max
  const temp = c.sheet.hpTemp
  const down = hp === 0

  return (
    <section className="session-panel" aria-label="Na mesa">
      <div className="session-grid">
        <HitPoints hp={hp} max={max} temp={temp} busy={act.isPending} send={send} />

        {down ? (
          <DeathSaves value={se.deathSaves} send={send} />
        ) : (
          <div className="session-block">
            <h3 className="label">Estado</h3>
            <button type="button" className={`toggle inspiration ${se.inspiration ? 'active' : ''}`} aria-pressed={se.inspiration}
              onClick={() => send({ inspiration: !se.inspiration })}>
              <Sparkles size={16} aria-hidden />Inspiração
            </button>
            <div className="exhaustion">
              <span className="label">Exaustão</span>
              <div className="stepper">
                <button type="button" aria-label="Menos exaustão" disabled={se.exhaustion <= 0} onClick={() => send({ exhaustion: se.exhaustion - 1 })}>−</button>
                <strong className={se.exhaustion > 0 ? 'is-condition' : ''}>{se.exhaustion}</strong>
                <button type="button" aria-label="Mais exaustão" disabled={se.exhaustion >= 6} onClick={() => send({ exhaustion: se.exhaustion + 1 })}>+</button>
              </div>
            </div>
          </div>
        )}

        <Resources c={c} send={send} />
      </div>

      <div className="session-block">
        <h3 className="label">Condições</h3>
        <div className="chips condition-chips">
          {CONDITIONS.map((k) => {
            const on = se.conditions.includes(k)
            return (
              <button key={k} type="button" className={on ? 'condition-on' : ''} aria-pressed={on}
                onClick={() => send({ conditions: on ? se.conditions.filter((x) => x !== k) : [...se.conditions, k] })}>
                {title(k)}
              </button>
            )
          })}
        </div>
      </div>

      {resting && <ShortRest c={c} busy={act.isPending} onCancel={() => setResting(false)}
        onRest={(op) => act.mutate(op, { onSuccess: () => setResting(false) })} />}

      <div className="session-footer">
        <ErrorBox error={act.error} />
        <span className="spacer" />
        <button type="button" aria-expanded={resting} onClick={() => setResting(!resting)}><Sunrise size={16} aria-hidden />Descanso curto</button>
        <button type="button" onClick={() => confirm('Descanso longo: PV cheios, espaços de magia de volta, metade dos dados de vida e −1 de exaustão. Confirmar?') && send({ rest: 'long' })}>
          <Moon size={16} aria-hidden />Descanso longo
        </button>
      </div>
    </section>
  )
}

function HitPoints({ hp, max, temp, busy, send }: {
  hp: number; max: number; temp: number; busy: boolean; send: (op: SessionOp) => void
}) {
  const [amount, setAmount] = useState('')
  const n = Math.max(0, Math.floor(Number(amount) || 0))
  const pct = max > 0 ? Math.min(100, (hp / max) * 100) : 0
  const low = hp > 0 && hp <= max / 4
  const apply = (op: SessionOp) => { send(op); setAmount('') }

  return (
    <div className="session-block hp-block">
      <h3 className="label">Pontos de vida</h3>
      <p className="hp-value">
        <strong className="num">{hp}</strong><span className="muted"> / {max}</span>
        {temp > 0 && <span className="badge hp-temp"><ShieldPlus size={12} aria-hidden />+{temp} temp.</span>}
      </p>
      <div className={`meter hp-meter ${low ? 'low' : ''} ${hp === 0 ? 'zero' : ''}`} role="meter"
        aria-valuemin={0} aria-valuemax={max} aria-valuenow={hp} aria-label="Pontos de vida">
        <span style={{ width: `${pct}%` }} />
      </div>
      {low && <p className="status-line danger"><Heart size={14} aria-hidden /> PV baixo</p>}
      {hp === 0 && <p className="status-line danger"><HeartCrack size={14} aria-hidden /> Caído — faça os testes contra a morte</p>}
      <form className="hp-controls" onSubmit={(e) => { e.preventDefault(); if (n) apply({ damage: n }) }}>
        <input type="number" inputMode="numeric" min={0} value={amount} placeholder="0" aria-label="Quantidade"
          onChange={(e) => setAmount(e.target.value)} />
        <button type="submit" className="ghost-danger" disabled={!n || busy}><Swords size={15} aria-hidden />Dano</button>
        <button type="button" disabled={!n || busy} onClick={() => apply({ heal: n })}><Heart size={15} aria-hidden />Cura</button>
        <button type="button" disabled={busy || (!n && temp === 0)} title="Define os PV temporários (não somam)"
          onClick={() => apply({ hpTemp: n })}><ShieldPlus size={15} aria-hidden />{n || temp === 0 ? 'Temp.' : 'Zerar temp.'}</button>
      </form>
    </div>
  )
}

function DeathSaves({ value, send }: { value: { successes: number; failures: number }; send: (op: SessionOp) => void }) {
  const set = (k: 'successes' | 'failures', i: number) =>
    send({ deathSaves: { ...value, [k]: value[k] === i + 1 ? i : i + 1 } })
  const status = value.successes >= 3 ? 'Estável' : value.failures >= 3 ? 'Morto' : null
  return (
    <div className="session-block death-saves">
      <h3 className="label">Testes contra a morte</h3>
      {(['successes', 'failures'] as const).map((k) => (
        <div key={k} className="pip-row">
          <span className="label">{k === 'successes' ? 'Sucessos' : 'Falhas'}</span>
          <span className="pips">
            {[0, 1, 2].map((i) => (
              <button key={i} type="button" className={`pip-btn ${k} ${value[k] > i ? 'on' : ''}`}
                aria-label={`${k === 'successes' ? 'Sucesso' : 'Falha'} ${i + 1}`} aria-pressed={value[k] > i} onClick={() => set(k, i)} />
            ))}
          </span>
        </div>
      ))}
      {status && <p className={`status-line ${status === 'Morto' ? 'danger' : 'heal'}`}>{status === 'Morto' ? <Skull size={14} aria-hidden /> : <Heart size={14} aria-hidden />} {status}</p>}
    </div>
  )
}

// Espaços de magia e dados de vida: quadradinhos cheios = disponíveis.
// Clicar num cheio gasta até ele; clicar num vazio devolve até ele.
function Resources({ c, send }: { c: CharacterFull; send: (op: SessionOp) => void }) {
  const slots: [string, number][] = []
  for (const sc of c.computed.spellcasting) {
    for (const [lvl, n] of Object.entries(sc.slots)) if (n > 0) slots.push([lvl, n])
  }
  const level = c.computed.level
  const hdUsed = c.session.hitDiceUsed
  return (
    <div className="session-block">
      {slots.length > 0 && (
        <>
          <h3 className="label">Espaços de magia</h3>
          {slots.map(([lvl, total]) => {
            const used = c.session.slotsUsed[lvl] ?? 0
            return (
              <PipLine key={lvl} label={`${lvl}º`} total={total} available={total - used} kind="magic"
                onSet={(available) => send({ slotsUsed: { [lvl]: total - available } })} />
            )
          })}
        </>
      )}
      <h3 className="label">Dados de vida <span className="muted">· {c.computed.hitDice.join(' + ')}</span></h3>
      <PipLine label="" total={level} available={level - hdUsed} kind="neutral"
        onSet={(available) => send({ hitDiceUsed: level - available })} />
    </div>
  )
}

function PipLine({ label, total, available, kind, onSet }: {
  label: string; total: number; available: number; kind: 'magic' | 'neutral'; onSet: (available: number) => void
}) {
  return (
    <div className="pip-row">
      {label && <span className="label">{label}</span>}
      <span className="pips">
        {Array.from({ length: total }, (_, i) => {
          const on = i < available
          return (
            <button key={i} type="button" className={`pip-btn ${kind} ${on ? 'on' : ''}`}
              aria-label={`${label ? `Espaço de ${label} círculo` : 'Dado de vida'} ${i + 1} de ${total}: ${on ? 'disponível (clique para gastar)' : 'gasto (clique para recuperar)'}`}
              onClick={() => onSet(on ? i : i + 1)} />
          )
        })}
      </span>
      <span className="num muted">{available}/{total}</span>
    </div>
  )
}

// Descanso curto (1 hora): gastar dados de vida. O jogador rola os dados na mesa
// e digita a SOMA; o servidor soma CON por dado e cura. Bruxo recupera os espaços.
function ShortRest({ c, busy, onRest, onCancel }: {
  c: CharacterFull; busy: boolean; onRest: (op: SessionOp) => void; onCancel: () => void
}) {
  const level = c.computed.level
  const available = level - c.session.hitDiceUsed
  const die = c.computed.hitDice.map((h) => h.replace(/^\d+/, '')).join('/') // "d10"
  const con = c.computed.abilities.con.mod
  const [count, setCount] = useState(Math.min(1, available))
  const [roll, setRoll] = useState('')
  const r = Math.floor(Number(roll) || 0)
  const heal = count > 0 && r > 0 ? Math.max(0, r + con * count) : 0
  const max = c.computed.hpMax
  const hp = c.sheet.hpCurrent ?? max

  return (
    <form className="short-rest" onSubmit={(e) => { e.preventDefault(); onRest(count > 0 && r > 0 ? { rest: 'short', spendHitDice: { count, roll: r } } : { rest: 'short' }) }}>
      <h3 className="label">Descanso curto · dados de vida</h3>
      <p className="muted small-note">
        Restam <strong>{available}</strong> de {level} ({die}). Role na mesa e digite a soma dos dados — o app soma {signedText(con)} de CON por dado.
        {available === 0 && ' Sem dados de vida: eles voltam no descanso longo (metade).'}
      </p>
      <div className="short-rest-row">
        <label className="field">
          <span>Dados a gastar</span>
          <span className="stepper">
            <button type="button" aria-label="Menos dados" disabled={count <= 0} onClick={() => setCount(count - 1)}>−</button>
            <strong>{count}</strong>
            <button type="button" aria-label="Mais dados" disabled={count >= available} onClick={() => setCount(count + 1)}>+</button>
          </span>
        </label>
        <label className="field">
          <span>Soma dos dados</span>
          <input type="number" inputMode="numeric" min={count} value={roll} disabled={count === 0} onChange={(e) => setRoll(e.target.value)} />
        </label>
        <div className="field">
          <span>Cura</span>
          <strong className="num rest-heal">{heal ? `+${Math.min(heal, max - hp)}` : '—'}</strong>
        </div>
      </div>
      <div className="actions">
        <button type="submit" className="primary" disabled={busy || (count > 0 && r <= 0)}>
          {count > 0 ? `Descansar e curar` : 'Descansar sem gastar dados'}
        </button>
        <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  )
}

const signedText = (n: number) => (n >= 0 ? `+${n}` : `${n}`)

