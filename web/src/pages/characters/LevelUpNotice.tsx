import { ArrowUpCircle, Check } from 'lucide-react'
import { Link } from 'react-router'
import { useProgression, useSessionAction } from '../../api/hooks'
import type { CharacterFull } from '../../api/types'
import { ErrorBox } from '../../components/common'

// Aviso na ficha quando o mestre sobe o nível pelo painel da sessão: o que veio
// de novo e o que é escolha do jogador (subclasse, aumento de atributo, magias).
// Some com "Entendi" (levelUpSeen). Só o dono e o mestre veem a ficha completa.
export function LevelUpNotice({ c }: { c: CharacterFull }) {
  const note = c.session.levelUp
  const cl = c.sheet.classes.find((x) => x.class === note?.class) ?? c.sheet.classes[0]
  const prog = useProgression(note && cl ? cl.class : '', cl?.subclass ?? '')
  const act = useSessionAction(c.id)
  if (!note || !cl) return null

  // níveis DESTA classe que entraram agora (multiclasse: conta só os da classe)
  const gained = note.to - note.from
  const fromLevel = cl.level - gained
  const fresh = (prog.data?.class === cl.class ? prog.data.levels : [])
    .filter((l) => l.level > fromLevel && l.level <= cl.level).flatMap((l) => l.features)
  const todo: string[] = []
  if (prog.data && prog.data.subclassLevel <= cl.level && !cl.subclass) todo.push('Escolher a subclasse')
  for (const ch of c.computed.choices) {
    if (!ch.done && !ch.optional) todo.push(ch.type === 'ability' ? 'Aumento de atributo: +2 em um ou +1 em dois (ou um talento)' : `Escolher: ${ch.name}`)
  }
  const sc = c.computed.spellcasting[0]
  if (sc?.mode) {
    const given = new Set((sc.subclassSpells ?? []).map((s) => s.slug))
    const cantrips = c.computed.spells.filter((s) => s.level === 0 && !given.has(s.slug)).length
    const leveled = c.computed.spells.filter((s) => s.level > 0).length
    if (cantrips < sc.cantripsKnown) todo.push(`Escolher ${sc.cantripsKnown - cantrips} truque(s)`)
    if (sc.mode !== 'prepared' && leveled < sc.spellsKnown) todo.push(`Escolher ${sc.spellsKnown - leveled} magia(s)`)
  }
  const others = fresh.filter((f) => !/ability score improvement/i.test(f.name))

  return (
    <section className="levelup-notice" aria-label="Nível novo">
      <ArrowUpCircle className="levelup-icon" aria-hidden />
      <div>
        <span className="label">O mestre subiu o nível</span>
        <h2>Nível {note.to}{gained > 1 && <small className="muted"> (do {note.from}º)</small>}</h2>
        <p className="muted">Os PV máximos já subiram (pela média).</p>
        {others.length > 0 && <p><span className="label">Novo</span> {[...new Set(others.map((f) => f.name))].join(' · ')}</p>}
        {todo.length > 0 ? (
          <ul className="levelup-todo">{todo.map((t, i) => <li key={i}>{t}</li>)}</ul>
        ) : <p>Nada para escolher: está tudo pronto.</p>}
        <div className="row compact">
          <Link className="button primary" to={`/fichas/${c.id}/subir-nivel`}><ArrowUpCircle size={15} aria-hidden />{todo.length > 0 ? 'Escolher e ver o que ganhei' : 'Ver o que ganhei'}</Link>
          <button type="button" className="ghost" disabled={act.isPending} onClick={() => act.mutate({ levelUpSeen: true })}>
            <Check size={15} aria-hidden />Dispensar
          </button>
        </div>
        <ErrorBox error={act.error} />
      </div>
    </section>
  )
}
