import { Heart, Swords } from 'lucide-react'
import { useState } from 'react'
import { useGame, useSessionAction, type useTokenActions } from '../../../api/hooks'
import type { Token } from '../../../api/types'
import { ErrorBox } from '../../../components/common'

// PV do token selecionado, na barra sobre o mapa. Monstro: guardado no token.
// Herói: a mesma ação da ficha, então o jogador vê na hora.

export function MonsterHP({ t, actions }: { t: Token; actions: ReturnType<typeof useTokenActions> }) {
  const patch = (p: Parameters<typeof actions.update.mutate>[0]['patch']) => actions.update.mutate({ id: t.id, patch: p })
  if (!t.hpMax) return <MaxHP onSet={(hpMax) => patch({ hpMax })} />
  return <HPForm label={t.label} hp={t.hp} max={t.hpMax} busy={actions.update.isPending} onDamage={(damage) => patch({ damage })} onHeal={(heal) => patch({ heal })} />
}

export function HeroHP({ t }: { t: Token }) {
  const game = useGame()
  const act = useSessionAction(t.characterId!)
  const h = game.data?.heroes.find((x) => x.id === t.characterId)
  if (!h) return null
  const max = h.computed.hpMax
  return (
    <>
      <HPForm label={t.label} hp={h.sheet.hpCurrent ?? max} max={max} temp={h.sheet.hpTemp} busy={act.isPending}
        onDamage={(damage) => act.mutate({ damage })} onHeal={(heal) => act.mutate({ heal })} />
      <ErrorBox error={act.error} />
    </>
  )
}

function HPForm({ label, hp, max, temp = 0, busy, onDamage, onHeal }: {
  label: string; hp: number; max: number; temp?: number; busy: boolean; onDamage: (n: number) => void; onHeal: (n: number) => void
}) {
  const [amount, setAmount] = useState('')
  const n = Math.max(0, Math.floor(Number(amount) || 0))
  const apply = (f: (n: number) => void) => { if (n) { f(n); setAmount('') } }
  return (
    <form className="token-hp" onSubmit={(e) => { e.preventDefault(); apply(onDamage) }}>
      <span><strong className="num">{hp}</strong><span className="muted">/{max} PV{temp > 0 && ` +${temp}`}</span></span>
      <input type="number" inputMode="numeric" min={0} max={9999} value={amount} placeholder="0" aria-label={`Dano ou cura em ${label}`} onChange={(e) => setAmount(e.target.value)} />
      <button type="submit" className="ghost-danger small-btn" disabled={!n || busy}><Swords size={15} aria-hidden />Dano</button>
      <button type="button" className="small-btn" disabled={!n || busy} onClick={() => apply(onHeal)}><Heart size={15} aria-hidden />Cura</button>
    </form>
  )
}

// Monstro cadastrado sem PV na ficha: o mestre define uma vez.
function MaxHP({ onSet }: { onSet: (n: number) => void }) {
  const [v, setV] = useState('')
  const n = Math.floor(Number(v) || 0)
  return (
    <form className="token-hp" onSubmit={(e) => { e.preventDefault(); if (n > 0) onSet(n) }}>
      <input type="number" min={1} max={9999} value={v} placeholder="PV" aria-label="PV máximos" onChange={(e) => setV(e.target.value)} />
      <button type="submit" className="small-btn" disabled={n < 1}>Definir PV</button>
    </form>
  )
}
