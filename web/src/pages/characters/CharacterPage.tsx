import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCampaigns, useCharacter, useDeleteCharacter, useMe, useSetCharacterCampaign, useUploadPhoto } from '../../api/hooks'
import { isFull, type CharacterFull, type CharacterPublic } from '../../api/types'
import { ClassIcon } from '../../components/ClassIcon'
import { FocusImage } from '../../components/FocusImage'
import { PhotoEditor } from '../../components/PhotoEditor'
import { ErrorBox, Loading } from '../../components/common'
import { ContentCampaign } from '../../lib/campaign'
import { cropOf } from '../../lib/crop'
import { Combat, ComputedWarnings, CoreStats, FeaturesAndProfs, SavesAndSkills } from './ComputedView'
import { InventoryTab, NotesTab, StoryTab } from './SheetNotebook'
import { SessionPanel } from './SessionPanel'
import { LevelUpNotice } from './LevelUpNotice'
import { useTableSocket } from '../../api/socket'
import { SpellsTab } from './SpellsTab'

const TABS = ['Combate', 'Magias', 'Perícias', 'Inventário', 'Recursos', 'História', 'Notas'] as const
type Tab = (typeof TABS)[number]

// /fichas/:id — dono e mestre veem tudo; os outros, o resumo público.
export function CharacterPage() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useCharacter(id)

  if (isLoading) return <Loading />
  if (error || !data) return <ErrorBox error={error} />

  return (
    <ContentCampaign value={data.campaignId ?? 'none'}>
      <div className="page char-page">
        <Banner c={data} />
        {isFull(data) ? <FullSheet c={data} /> : <PublicSheet c={data} />}
      </div>
    </ContentCampaign>
  )
}

// Cabeçalho da ficha: retrato pequeno (troca na hora) e a identidade ao lado.
// (O banner com o retrato de fundo saiu a pedido do Nathan: com foto comum não fica bom.)
function Banner({ c }: { c: CharacterPublic }) {
  const upload = useUploadPhoto(c.id)
  const cls = c.classes[0]?.class ?? ''
  return (
    <header className="char-head">
      <div className="char-head-portrait">
        {c.photo ? <FocusImage src={c.photo} focus={cropOf(c.photoCrop, 'tall')} alt={`Retrato de ${c.name}`} /> : <ClassIcon slug={cls} size={44} />}
      </div>
      <div className="char-head-info">
        <p className="label">{[c.raceName, `nível ${c.level}`].filter(Boolean).join(' · ')}</p>
        <h1>{c.name}</h1>
        <p className="char-banner-class">{cls && <ClassIcon slug={cls} size={20} />}{c.classSummary || 'sem classe'}</p>
        <div className="char-banner-meta">
          <span><span className="label">Jogador</span> {c.ownerName}</span>
          <span><span className="label">Campanha</span> {c.canEdit ? <CampaignSelect c={c} /> : (c.campaignName || '—')}</span>
        </div>
      </div>
      {c.canEdit && (
        <div className="char-head-tools">
          <PhotoEditor kind="hero" noun="retrato" name={c.name} photo={c.photo} crop={c.photoCrop} onSave={(v) => upload.mutateAsync(v)} />
          <OwnerActions c={c} />
        </div>
      )}
    </header>
  )
}

// Em que campanha o herói está jogando ("fora" = guardado). O dono escolhe entre as
// campanhas dele; o mestre só tira o herói da campanha, e aí deixa de ver a ficha.
function CampaignSelect({ c }: { c: CharacterPublic }) {
  const { data: me } = useMe()
  const { data } = useCampaigns()
  const set = useSetCharacterCampaign(c.id)
  const nav = useNavigate()
  const owner = c.ownerId === me?.id
  function change(id: string) {
    if (owner) return set.mutate(id || null)
    if (confirm(`Tirar ${c.name} de ${c.campaignName}? Só ${c.ownerName} pode trazer a ficha de volta.`)) {
      set.mutate(null, { onSuccess: () => nav('/fichas') })
    }
  }
  return (
    <select className="campaign-select" aria-label="Campanha do herói" value={c.campaignId ?? ''} disabled={set.isPending}
      onChange={(e) => change(e.target.value)}>
      <option value="">fora de campanha</option>
      {data?.filter((k) => owner || k.id === c.campaignId).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
    </select>
  )
}

function OwnerActions({ c }: { c: CharacterPublic }) {
  const del = useDeleteCharacter()
  const nav = useNavigate()
  return (
    <>
      <Link to={`/fichas/${c.id}/editar`} className="button"><Pencil size={16} aria-hidden />Editar personagem</Link>
      <button
        className="danger"
        onClick={() => confirm(`Apagar ${c.name}? Não dá para desfazer.`) && del.mutate(c.id, { onSuccess: () => nav('/fichas') })}
      >
        Apagar
      </button>
    </>
  )
}

// Quem não é dono nem mestre: retrato, identidade, história e aparência.
function PublicSheet({ c }: { c: CharacterPublic }) {
  return (
    <div className="prose sheet-story">
      <h3 className="label">História</h3>
      <p className="pre">{c.story || '—'}</p>
      <h3 className="label">Aparência</h3>
      <p className="pre">{c.appearance || '—'}</p>
      <p className="muted small-note">Atributos, inventário e notas são do jogador e do mestre.</p>
    </div>
  )
}

function FullSheet({ c }: { c: CharacterFull }) {
  useTableSocket('ficha') // mudanças feitas pelo mestre na tela de jogo chegam ao vivo
  const [tab, setTab] = useState<Tab>('Combate')
  const s = c.sheet
  // a aba Magias só aparece para quem conjura (ou já tem magias na ficha)
  const casts = c.computed.spellcasting.some((x) => x.mode) || c.computed.spells.length > 0
  return (
    <>
      <div className="char-stats">
        <CoreStats c={c.computed} hpCurrent={s.hpCurrent} />
      </div>
      <LevelUpNotice c={c} />
      <SessionPanel c={c} />
      <ComputedWarnings c={c.computed} editTo={c.session.levelUp ? undefined : `/fichas/${c.id}/editar?passo=escolhas`} />
      <div className="tabs" role="tablist">
        {TABS.filter((t) => t !== 'Magias' || casts).map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'Combate' && <Combat c={c.computed} />}
        {tab === 'Magias' && <SpellsTab c={c} />}
        {tab === 'Perícias' && <SavesAndSkills c={c.computed} />}
        {tab === 'Inventário' && <InventoryTab c={c} />}
        {tab === 'Recursos' && <FeaturesAndProfs c={c.computed} />}
        {tab === 'História' && <StoryTab c={c} />}
        {tab === 'Notas' && <NotesTab c={c} />}
      </div>
    </>
  )
}
