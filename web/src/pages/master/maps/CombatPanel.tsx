import { Dices, Skull, SkipBack, SkipForward, Swords } from 'lucide-react'
import { useGame, type useCombatActions, type useTokenActions } from '../../../api/hooks'
import type { MapDetail, Token } from '../../../api/types'
import { turnOrder } from '../../../components/map/turns'
import { ErrorBox } from '../../../components/common'

// Aba "Combate" (ADR 0044): iniciativa e turnos. Os jogadores rolam os próprios
// dados e o mestre digita; os monstros o sistema rola.
type Props = {
  m: MapDetail
  selectedId: string | null
  combat: ReturnType<typeof useCombatActions>
  actions: ReturnType<typeof useTokenActions>
  onFocus: (t: Token) => void
}

export function CombatPanel({ m, selectedId, combat, actions, onFocus }: Props) {
  const game = useGame()
  const started = m.combatRound > 0
  const fighters = m.tokens.filter((t) => t.kind !== 'marker')
  // Antes de começar a lista não muda de lugar, para digitar uma iniciativa atrás da outra.
  const list = started
    ? turnOrder(m.tokens)
    : [...fighters.filter((t) => t.kind === 'character'), ...fighters.filter((t) => t.kind === 'monster')]
  const waiting = started ? fighters.filter((t) => t.initiative === undefined) : []
  const turn = m.tokens.find((t) => t.id === m.turnTokenId)
  const monstersLeft = fighters.some((t) => t.kind === 'monster' && t.initiative === undefined)

  const hpOf = (t: Token) => {
    if (t.kind === 'monster') return t.hpMax ? { hp: t.hp, max: t.hpMax } : null
    const h = game.data?.heroes.find((x) => x.id === t.characterId)
    return h ? { hp: h.sheet.hpCurrent ?? h.computed.hpMax, max: h.computed.hpMax } : null
  }
  const row = (t: Token) => {
    const hp = hpOf(t)
    const now = t.id === m.turnTokenId
    const bonus = t.initBonus ?? 0
    return (
      <li key={t.id} className={`${t.id === selectedId ? 'active' : ''} ${now ? 'is-turn' : ''} ${hp?.hp === 0 ? 'is-down' : ''}`} aria-current={now ? 'step' : undefined}>
        <InitiativeInput key={t.initiative} t={t} onSet={(v) => actions.update.mutate({ id: t.id, patch: v === null ? { clearInitiative: true } : { initiative: v } })} />
        <button type="button" className="creature-pick" aria-pressed={t.id === selectedId} onClick={() => onFocus(t)}>
          <span>{t.label}</span>
          {hp?.hp === 0 && <Skull size={14} role="img" aria-label="caído" />}
          {t.hidden && <small className="muted">oculto</small>}
        </button>
        {hp && <small className="num combat-hp">{hp.hp}/{hp.max}</small>}
        {t.initiative === undefined && (
          <button type="button" className="ghost icon" aria-label={`Rolar iniciativa de ${t.label}`} title={`Rolar d20 ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)}`}
            disabled={combat.isPending} onClick={() => combat.mutate({ op: 'roll', tokenId: t.id })}><Dices size={16} aria-hidden /></button>
        )}
      </li>
    )
  }

  return (
    <>
      {started && (
        <div className="combat-now">
          <span className="label">Rodada {m.combatRound}</span>
          <strong>{turn ? `Vez de ${turn.label}` : 'Ninguém na vez'}</strong>
        </div>
      )}
      <div className="panel-actions">
        {started ? (
          <>
            <button type="button" disabled={combat.isPending} onClick={() => combat.mutate({ op: 'prev' })}><SkipBack size={16} aria-hidden />Voltar</button>
            <button type="button" className="primary" disabled={combat.isPending} onClick={() => combat.mutate({ op: 'next' })}><SkipForward size={16} aria-hidden />Próximo turno</button>
          </>
        ) : (
          <button type="button" className="primary" disabled={combat.isPending || !fighters.some((t) => t.initiative !== undefined)} onClick={() => combat.mutate({ op: 'start' })}>
            <Swords size={16} aria-hidden />Começar
          </button>
        )}
        {monstersLeft && <button type="button" disabled={combat.isPending} onClick={() => combat.mutate({ op: 'roll' })}><Dices size={16} aria-hidden />Rolar monstros</button>}
      </div>
      <ErrorBox error={combat.error} />
      {fighters.length === 0
        ? <p className="muted">Ponha os heróis e os monstros no mapa pelas abas Grupo e Criaturas.</p>
        : !started && <p className="muted">Digite a iniciativa que cada jogador rolou. Os monstros você rola de uma vez.</p>}
      <ul className="creature-list combat-list">{list.map(row)}</ul>
      {waiting.length > 0 && (
        <section>
          <h3 className="label">Sem iniciativa</h3>
          <ul className="creature-list combat-list">{waiting.map(row)}</ul>
        </section>
      )}
      {started && (
        <button type="button" className="ghost" disabled={combat.isPending}
          onClick={() => confirm('Encerrar o combate? A iniciativa de todos é apagada; os PV ficam como estão.') && combat.mutate({ op: 'end' })}>Encerrar combate</button>
      )}
    </>
  )
}

// Grava ao sair do campo ou no Enter; vazio tira da ordem.
function InitiativeInput({ t, onSet }: { t: Token; onSet: (v: number | null) => void }) {
  function commit(el: HTMLInputElement) {
    const v = el.value.trim() === '' ? null : Math.round(Number(el.value))
    if (v !== (t.initiative ?? null)) onSet(v)
  }
  return <input className="combat-init" type="number" min={-20} max={99} defaultValue={t.initiative ?? ''} placeholder="–" aria-label={`Iniciativa de ${t.label}`}
    onBlur={(e) => commit(e.currentTarget)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}
