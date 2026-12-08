import { ArrowUpCircle, ScrollText } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useCharacter } from '../../api/hooks'
import { isFull, type CharacterFull } from '../../api/types'
import { ClassIcon } from '../../components/ClassIcon'
import { ErrorBox, Loading } from '../../components/common'
import { InfoDialog } from '../../components/InfoDialog'
import { ContentCampaign } from '../../lib/campaign'
import { Combat, CoreStats, FeaturesAndProfs, SavesAndSkills } from '../characters/ComputedView'
import { InventoryTab } from '../characters/SheetNotebook'
import { SpellsTab } from '../characters/SpellsTab'

const TABS = ['Inventário', 'Combate', 'Magias', 'Perícias', 'Recursos'] as const
type HeroTab = (typeof TABS)[number]
export type HeroPeek = { id: string; name: string; tab: HeroTab } // quem está aberto, e em que aba

// A ficha do herói numa janela, sem sair da sessão (ADR 0048). São as mesmas partes da
// página da ficha: mexer no inventário aqui muda na tela do jogador na hora.
export function HeroDialog({ peek, onClose }: { peek: HeroPeek | null; onClose: () => void }) {
  return (
    <InfoDialog open={!!peek} onClose={onClose} title={peek?.name ?? ''} kicker="Ficha">
      {peek && <HeroWindow id={peek.id} start={peek.tab} />}
    </InfoDialog>
  )
}

function HeroWindow({ id, start }: { id: string; start: HeroTab }) {
  const { data, isLoading, error } = useCharacter(id)
  if (isLoading) return <Loading />
  if (!data || !isFull(data)) return <ErrorBox error={error ?? new Error('Esta ficha não está mais na campanha.')} />
  return <ContentCampaign value={data.campaignId ?? 'none'}><Sheet c={data} start={start} /></ContentCampaign>
}

function Sheet({ c, start }: { c: CharacterFull; start: HeroTab }) {
  const [tab, setTab] = useState(start)
  const casts = c.computed.spellcasting.some((x) => x.mode) || c.computed.spells.length > 0
  const cls = c.classes[0]?.class ?? ''
  return (
    <div className="hero-window">
      <div className="hero-window-head">
        <span className="entry-meta with-icon">{cls && <ClassIcon slug={cls} size={14} />}{c.classSummary} · {c.raceName} · {c.ownerName}</span>
        {c.session.levelUp && <Link className="button small-btn" to={`/fichas/${c.id}/subir-nivel`}><ArrowUpCircle size={14} aria-hidden />Escolhas do nível {c.session.levelUp.to}</Link>}
        <Link className="button ghost small-btn" to={`/fichas/${c.id}`}><ScrollText size={14} aria-hidden />Ficha completa</Link>
      </div>
      <div className="tabs" role="tablist" aria-label={`Ficha de ${c.name}`}>
        {TABS.filter((t) => t !== 'Magias' || casts).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={t === tab} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab}>
        {tab === 'Inventário' && <InventoryTab c={c} />}
        {tab === 'Combate' && <><CoreStats c={c.computed} hpCurrent={c.sheet.hpCurrent} /><Combat c={c.computed} /></>}
        {tab === 'Magias' && <SpellsTab c={c} />}
        {tab === 'Perícias' && <SavesAndSkills c={c.computed} />}
        {tab === 'Recursos' && <FeaturesAndProfs c={c.computed} />}
      </div>
    </div>
  )
}
