import { ArrowUpCircle, Backpack, ChevronDown, Heart, HeartCrack, Moon, ShieldPlus, Sparkles, Sunrise, Swords } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useLevelUp, useSessionAction } from '../../api/hooks'
import type { CharacterFull, SessionOp } from '../../api/types'
import { ClassIcon } from '../../components/ClassIcon'
import { FocusImage } from '../../components/FocusImage'
import { cropOf } from '../../lib/crop'
import { ErrorBox } from '../../components/common'
import { HeroDialog, type HeroPeek } from './HeroDialog'

const title = (slug: string) => slug[0].toUpperCase() + slug.slice(1)

// Cartão de um herói no painel do mestre: PV, condições, descanso e nível.
// Cada clique é o mesmo PATCH da ficha (ou o POST de subir de nível); o servidor
// avisa pelo WebSocket e a ficha do jogador atualiza junto.
// mapAction: pôr/achar no mapa; selected: o token dele está selecionado no mapa.
export function HeroCard({ h, conditions, online, selected, mapAction }: {
  h: CharacterFull; conditions: string[]; online: boolean; selected?: boolean; mapAction?: ReactNode
}) {
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    // só com o painel ao lado do mapa: no celular rolaria a página para longe dele
    if (selected && matchMedia('(min-width: 1101px)').matches) card.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const act = useSessionAction(h.id)
  const levelUp = useLevelUp()
  const send = (op: SessionOp) => act.mutate(op)
  const [amount, setAmount] = useState('')
  const [pickCond, setPickCond] = useState(false)
  const [more, setMore] = useState(false)
  const [peek, setPeek] = useState<HeroPeek | null>(null)
  const n = Math.max(0, Math.floor(Number(amount) || 0))
  const max = h.computed.hpMax
  const hp = h.sheet.hpCurrent ?? max
  const temp = h.sheet.hpTemp
  const se = h.session
  const pct = max ? Math.min(100, (hp / max) * 100) : 0
  const low = hp > 0 && hp <= max / 4
  const cls = h.classes[0]?.class ?? ''
  const level = h.computed.level
  const casters = h.computed.spellcasting.filter((x) => x.mode)
  const slots = h.computed.spellcasting.flatMap((x) => Object.entries(x.slots)).filter(([, total]) => total > 0)
  const apply = (op: SessionOp) => { send(op); setAmount('') }

  return (
    <article ref={card} className={`hero-card ${hp === 0 ? 'down' : ''} ${selected ? 'selected' : ''}`}>
      <header className="hero-head">
        <div className="hero-portrait">
          {h.photo ? <FocusImage src={h.photo} focus={cropOf(h.photoCrop, 'tall')} /> : <span>{h.name[0]}</span>}
          <span className={`presence-dot ${online ? 'on' : ''}`} title={online ? 'conectado' : 'desconectado'} />
        </div>
        <div className="hero-id">
          <button type="button" className="hero-name" title="Ver a ficha aqui" onClick={() => setPeek({ id: h.id, name: h.name, tab: 'Combate' })}>{h.name}</button>
          <span className="entry-meta with-icon">{cls && <ClassIcon slug={cls} size={14} />}{h.classSummary} · {h.raceName}</span>
          <span className="entry-meta">{h.ownerName} · {online ? 'conectado' : 'fora'}</span>
        </div>
        <div className="hero-ac" title="Classe de Armadura"><span className="label">CA</span><strong>{h.computed.ac}</strong></div>
      </header>

      <div className="hero-hp">
        <p className="hp-value">
          <strong className="num">{hp}</strong><span className="muted"> / {max}</span>
          {temp > 0 && <span className="badge hp-temp"><ShieldPlus size={12} aria-hidden />+{temp}</span>}
        </p>
        <div className={`meter hp-meter ${low ? 'low' : ''} ${hp === 0 ? 'zero' : ''}`} role="meter"
          aria-valuemin={0} aria-valuemax={max} aria-valuenow={hp} aria-label={`PV de ${h.name}`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        {hp === 0 && (
          <p className="status-line danger">
            <HeartCrack size={14} aria-hidden /> Caído · testes {se.deathSaves.successes}✓ {se.deathSaves.failures}✗
          </p>
        )}
        {low && <p className="status-line danger"><Heart size={14} aria-hidden /> PV baixo</p>}
      </div>

      <dl className="hero-facts">
        <div title="Percepção passiva"><dt>Percepção</dt><dd>{h.computed.passivePerception}</dd></div>
        <div title="Deslocamento por turno"><dt>Desloc.</dt><dd>{h.computed.speed} pés</dd></div>
        {casters.map((x) => <div key={x.classSlug} title={`CD das magias de ${x.class}`}><dt>CD magia</dt><dd>{x.saveDc}</dd></div>)}
        {slots.length > 0 && (
          <div title="Espaços de magia que sobram, por círculo">
            <dt>Espaços</dt><dd>{slots.map(([lvl, total]) => `${lvl}º ${total - (se.slotsUsed[lvl] ?? 0)}/${total}`).join(' · ')}</dd>
          </div>
        )}
      </dl>

      <form className="hp-controls" onSubmit={(e) => { e.preventDefault(); if (n) apply({ damage: n }) }}>
        <input type="number" inputMode="numeric" min={0} value={amount} placeholder="0" aria-label={`Quantidade para ${h.name}`}
          onChange={(e) => setAmount(e.target.value)} />
        <button type="submit" className="ghost-danger" disabled={!n || act.isPending}><Swords size={15} aria-hidden />Dano</button>
        <button type="button" disabled={!n || act.isPending} onClick={() => apply({ heal: n })}><Heart size={15} aria-hidden />Cura</button>
        <button type="button" disabled={!n || act.isPending} title="Define os PV temporários" onClick={() => apply({ hpTemp: n })}>
          <ShieldPlus size={15} aria-hidden />Temp.
        </button>
      </form>

      <div className="hero-conditions">
        {se.conditions.map((c) => (
          <button key={c} type="button" className="condition-on" title="Tirar condição"
            onClick={() => send({ conditions: se.conditions.filter((x) => x !== c) })}>{title(c)} ×</button>
        ))}
        {se.exhaustion > 0 && <span className="badge is-condition">Exaustão {se.exhaustion}</span>}
        {se.inspiration && <span className="badge"><Sparkles size={11} aria-hidden />inspiração</span>}
        <button type="button" className="ghost small-btn" aria-expanded={pickCond} onClick={() => setPickCond(!pickCond)}>
          {pickCond ? 'Fechar' : '+ Condição'}
        </button>
      </div>
      {pickCond && (
        <div className="chips condition-chips">
          {conditions.map((k) => {
            const on = se.conditions.includes(k)
            return (
              <button key={k} type="button" className={on ? 'condition-on' : ''} aria-pressed={on}
                onClick={() => send({ conditions: on ? se.conditions.filter((x) => x !== k) : [...se.conditions, k] })}>{title(k)}</button>
            )
          })}
          <button type="button" className={se.inspiration ? 'active' : ''} aria-pressed={se.inspiration}
            onClick={() => send({ inspiration: !se.inspiration })}><Sparkles size={14} aria-hidden />Inspiração</button>
          <span className="exhaustion">
            <span className="label">Exaustão</span>
            <span className="stepper">
              <button type="button" aria-label="Menos exaustão" disabled={se.exhaustion <= 0} onClick={() => send({ exhaustion: se.exhaustion - 1 })}>−</button>
              <strong>{se.exhaustion}</strong>
              <button type="button" aria-label="Mais exaustão" disabled={se.exhaustion >= 6} onClick={() => send({ exhaustion: se.exhaustion + 1 })}>+</button>
            </span>
          </span>
        </div>
      )}

      {se.levelUp && (
        <p className="hero-pending">
          <span>Nível {se.levelUp.to}: falta o jogador escolher.</span>
          <Link to={`/fichas/${h.id}/subir-nivel`}>Fazer as escolhas</Link>
        </p>
      )}
      <div className="hero-more">
        <button type="button" className="small-btn" onClick={() => setPeek({ id: h.id, name: h.name, tab: 'Inventário' })}><Backpack size={14} aria-hidden />Inventário</button>
        <button type="button" className="small-btn" disabled={levelUp.isPending || level >= 20} title={level >= 20 ? 'Já está no nível máximo' : `Do nível ${level} para o ${level + 1}`}
          onClick={() => confirm(`Subir ${h.name} para o nível ${level + 1}? Os PV máximos sobem; o jogador escolhe o resto na ficha.`) && levelUp.mutate({ id: h.id })}>
          <ArrowUpCircle size={14} aria-hidden />Subir nível
        </button>
        {mapAction}
        <button type="button" className="ghost small-btn" aria-expanded={more} onClick={() => setMore(!more)}>
          Descanso<ChevronDown size={14} aria-hidden />
        </button>
      </div>
      {/* descanso de UM herói, quando só ele descansa */}
      {more && <footer className="hero-foot">
        <button type="button" className="ghost small-btn" disabled={act.isPending}
          title="Bruxo recupera os espaços; os dados de vida o jogador gasta na ficha"
          onClick={() => confirm(`Descanso curto para ${h.name}?`) && send({ rest: 'short' })}>
          <Sunrise size={14} aria-hidden />Curto
        </button>
        <button type="button" className="ghost small-btn" disabled={act.isPending}
          onClick={() => confirm(`Descanso longo para ${h.name}? PV cheios, espaços de volta.`) && send({ rest: 'long' })}>
          <Moon size={14} aria-hidden />Longo
        </button>
      </footer>}
      <ErrorBox error={act.error ?? levelUp.error} />
      <HeroDialog peek={peek} onClose={() => setPeek(null)} />
    </article>
  )
}
