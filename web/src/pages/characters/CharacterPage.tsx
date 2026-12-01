import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCharacter, useDeleteCharacter, useUploadPhoto } from '../../api/hooks'
import { isFull, type CharacterFull, type CharacterPublic } from '../../api/types'
import { ErrorBox, Loading, Page } from '../../components/common'
import { Combat, ComputedWarnings, CoreStats, FeaturesAndProfs, Inventory, SavesAndSkills } from './ComputedView'

const TABS = ['Combate', 'Perícias', 'Inventário', 'Recursos', 'História', 'Notas'] as const
type Tab = (typeof TABS)[number]

// /fichas/:id — dono e mestre veem tudo; os outros, o resumo público.
export function CharacterPage() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useCharacter(id)

  if (isLoading) return <Loading />
  if (error || !data) return <ErrorBox error={error} />

  return (
    <Page title={data.name} actions={data.canEdit && <OwnerActions c={data} />}>
      <Header c={data} />
      {isFull(data) ? <FullSheet c={data} /> : <PublicSheet c={data} />}
    </Page>
  )
}

function Header({ c }: { c: CharacterPublic }) {
  const upload = useUploadPhoto(c.id)
  return (
    <div className="char-header">
      <div className="avatar big">
        {c.photo ? <img src={c.photo} alt={c.name} /> : <span>{c.name[0]}</span>}
        {c.canEdit && (
          <label className="upload">
            trocar foto
            <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
          </label>
        )}
      </div>
      <div>
        <p className="big">{[c.raceName, c.classSummary].filter(Boolean).join(' · ')}</p>
        <p className="muted">nível {c.level} · jogador: {c.ownerName}</p>
        <ErrorBox error={upload.error} />
      </div>
    </div>
  )
}

function OwnerActions({ c }: { c: CharacterPublic }) {
  const del = useDeleteCharacter()
  const nav = useNavigate()
  return (
    <>
      <Link to={`/fichas/${c.id}/editar`} className="button">Editar</Link>
      <button
        className="danger"
        onClick={() => confirm(`Apagar ${c.name}? Não dá para desfazer.`) && del.mutate(c.id, { onSuccess: () => nav('/fichas') })}
      >
        Apagar
      </button>
    </>
  )
}

function PublicSheet({ c }: { c: CharacterPublic }) {
  return (
    <div className="card">
      <p className="muted">Você vê o resumo público desta ficha. Atributos, inventário e notas são do jogador e do mestre.</p>
      <h3>História</h3>
      <p className="pre">{c.story || '—'}</p>
      <h3>Aparência</h3>
      <p className="pre">{c.appearance || '—'}</p>
    </div>
  )
}

function FullSheet({ c }: { c: CharacterFull }) {
  const [tab, setTab] = useState<Tab>('Combate')
  const s = c.sheet
  return (
    <>
      <ComputedWarnings c={c.computed} />
      <CoreStats c={c.computed} hpCurrent={s.hpCurrent} />
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === 'Combate' && <Combat c={c.computed} />}
      {tab === 'Perícias' && <SavesAndSkills c={c.computed} />}
      {tab === 'Inventário' && <Inventory sheet={s} />}
      {tab === 'Recursos' && <FeaturesAndProfs c={c.computed} />}
      {tab === 'História' && (
        <div className="card">
          <h3>História</h3><p className="pre">{s.story || '—'}</p>
          <h3>Aparência</h3><p className="pre">{s.appearance || '—'}</p>
          <h3>Personalidade</h3><p className="pre">{s.personality || '—'}</p>
        </div>
      )}
      {tab === 'Notas' && <div className="card"><p className="pre">{s.notes || '—'}</p></div>}
    </>
  )
}
