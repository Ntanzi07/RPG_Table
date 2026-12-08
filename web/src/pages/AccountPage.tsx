import { useQueryClient } from '@tanstack/react-query'
import { Crown, ImagePlus, Plus, ShieldUser, Trash2, UserRound } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  useCampaigns, useChangeEmail, useChangePassword, useCharacters, useEnterCampaign, useGoogleLink, useGoogleUnlink, useHealth, useMe, useProfile,
} from '../api/hooks'
import type { User } from '../api/types'
import { Avatar } from '../components/Avatar'
import { ErrorBox, Field, Loading, Page } from '../components/common'
import { GoogleButton, GoogleFlow } from '../components/GoogleFlow'
import { PasswordField } from '../components/PasswordField'
import { IMAGE_ACCEPT, imageProblem } from '../lib/image'
import { CharacterCard } from './characters/CharacterCard'

// /conta — quem é a pessoa, as fichas e campanhas dela, e os dados de acesso (ADR 0042).
export function AccountPage() {
  const { data: me } = useMe()
  if (!me) return null
  return (
    <Page title="Minha conta">
      <ProfileHeader me={me} />
      <MyCharacters me={me} />
      <MyCampaigns />
      <section>
        <h2>Dados de acesso</h2>
        <div className="account-cards">
          <NameCard me={me} />
          <EmailCard me={me} />
          <PasswordCard me={me} />
          <GoogleCard me={me} />
        </div>
      </section>
    </Page>
  )
}

const countCampaigns = (n: number) => `${n} campanha${n > 1 ? 's' : ''}`

function ProfileHeader({ me }: { me: User }) {
  const { setPhoto, removePhoto } = useProfile()
  const { data: campaigns } = useCampaigns()
  const inputId = useId()
  const [problem, setProblem] = useState<string | null>(null)
  const masters = campaigns?.filter((c) => c.master).length ?? 0
  const plays = (campaigns?.length ?? 0) - masters
  const busy = setPhoto.isPending || removePhoto.isPending

  function pick(f?: File) {
    if (!f) return
    const p = imageProblem(f)
    setProblem(p)
    removePhoto.reset()
    if (!p) setPhoto.mutate(f)
  }

  return (
    <section className="profile">
      <Avatar name={me.username} photo={me.photo} large />
      <div className="profile-id">
        <strong className="profile-name">{me.username}</strong>
        <span className="muted">{me.email || 'sem e-mail'}</span>
        <span className="profile-roles">
          {me.isAdmin && <span className="badge"><ShieldUser size={12} aria-hidden />admin do site</span>}
          {masters > 0 && <span className="badge"><Crown size={12} aria-hidden />mestre de {countCampaigns(masters)}</span>}
          {plays > 0 && <span className="badge"><UserRound size={12} aria-hidden />jogador em {countCampaigns(plays)}</span>}
        </span>
        <div className="actions">
          <input id={inputId} className="sr-only" type="file" accept={IMAGE_ACCEPT} disabled={busy}
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
          <label htmlFor={inputId} className="button"><ImagePlus size={16} aria-hidden />{setPhoto.isPending ? 'Enviando…' : me.photo ? 'Trocar foto' : 'Pôr foto'}</label>
          {me.photo && (
            <button type="button" className="ghost" disabled={busy} onClick={() => { setProblem(null); setPhoto.reset(); removePhoto.mutate() }}>
              <Trash2 size={16} aria-hidden />Tirar foto
            </button>
          )}
        </div>
        {problem ? <p className="error" role="alert">{problem}</p> : <ErrorBox error={setPhoto.error ?? removePhoto.error} />}
      </div>
    </section>
  )
}

function MyCharacters({ me }: { me: User }) {
  const { data, isLoading, error } = useCharacters()
  const mine = data?.filter((c) => c.ownerId === me.id)
  return (
    <section>
      <div className="section-head">
        <h2>Minhas fichas</h2>
        <Link to="/fichas/nova" className="button"><Plus size={16} aria-hidden />Nova ficha</Link>
      </div>
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {mine?.length === 0 && <p className="muted">Você ainda não tem fichas.</p>}
      <div className="grid">{mine?.map((c) => <CharacterCard key={c.id} c={c} />)}</div>
    </section>
  )
}

function MyCampaigns() {
  const { data, isLoading, error } = useCampaigns()
  const enter = useEnterCampaign()
  const nav = useNavigate()
  return (
    <section>
      <div className="section-head">
        <h2>Minhas campanhas</h2>
        <Link to="/campanhas" className="button">Ver campanhas</Link>
      </div>
      {isLoading && <Loading />}
      <ErrorBox error={error} />
      {data?.length === 0 && <p className="muted">Nenhuma ainda. Crie a sua ou peça ao mestre para adicionar você.</p>}
      <ul className="plain member-list">
        {data?.map((c) => (
          <li key={c.id}>
            {c.master ? <Crown size={18} aria-hidden /> : <UserRound size={18} aria-hidden />}
            <span>
              <strong>{c.name}</strong>
              <small className="muted">{c.master ? 'Você é o mestre' : `Você joga · mestre: ${c.masterName || 'ninguém'}`}</small>
            </span>
            <button type="button" aria-label={`Entrar em ${c.name}`} onClick={() => { enter(c.id); nav('/') }}>Entrar</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function NameCard({ me }: { me: User }) {
  const { rename } = useProfile()
  const [name, setName] = useState(me.username)
  return (
    <form className="card narrow" onSubmit={(e) => { e.preventDefault(); rename.mutate(name, { onSuccess: (u) => setName(u.username) }) }}>
      <h2>Nome</h2>
      <p className="muted">É como a mesa vê você{me.hasPassword && ', e também o nome para entrar no site'}.</p>
      <Field label="Nome de usuário">
        <input value={name} minLength={2} maxLength={32} required autoComplete="username" autoCapitalize="none" spellCheck={false}
          onChange={(e) => { setName(e.target.value); rename.reset() }} />
      </Field>
      <ErrorBox error={rename.error} />
      {rename.isSuccess && <p className="ok" role="status">Nome salvo.</p>}
      <button disabled={rename.isPending || name.trim() === me.username}>Salvar nome</button>
    </form>
  )
}

// Pede a senha atual: quem troca o e-mail consegue trocar a senha depois (ADR 0034).
function EmailCard({ me }: { me: User }) {
  const change = useChangeEmail()
  const [email, setEmail] = useState(me.email)
  const [password, setPassword] = useState('')
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    change.mutate({ email, password }, { onSuccess: () => setPassword('') })
  }
  return (
    <form className="card narrow" onSubmit={onSubmit}>
      <h2>E-mail</h2>
      <p className="muted">{me.email ? 'Serve para entrar e para recuperar a senha.' : 'Sem e-mail, só o admin consegue recuperar sua senha.'}</p>
      <Field label="E-mail">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </Field>
      {me.hasPassword && <PasswordField label="Senha atual" value={password} onChange={setPassword} />}
      <ErrorBox error={change.error} />
      {change.isSuccess && <p className="ok" role="status">{me.email ? 'E-mail salvo.' : 'E-mail removido.'}</p>}
      <button disabled={change.isPending || email.trim() === me.email}>Salvar e-mail</button>
    </form>
  )
}

function GoogleCard({ me }: { me: User }) {
  const { data: health } = useHealth()
  const qc = useQueryClient()
  const link = useGoogleLink()
  const unlink = useGoogleUnlink()
  const [password, setPassword] = useState('')
  if (!health?.googleEnabled && !me.google) return null
  if (me.google) {
    return (
      <section className="card narrow">
        <h2>Google</h2>
        <p>Ligado: você entra com a sua conta Google.</p>
        {me.hasPassword
          ? <button disabled={unlink.isPending} onClick={() => confirm('Desligar o Google? Você passa a entrar só com a senha.') && unlink.mutate()}>Desligar</button>
          : <p className="muted">Para desligar, crie uma senha antes.</p>}
        <ErrorBox error={unlink.error} />
      </section>
    )
  }
  if (link.data) {
    return (
      <section className="card narrow">
        <GoogleFlow start={link.data} onCancel={() => link.reset()} onDone={(u) => { link.reset(); qc.setQueryData(['me'], u) }} />
      </section>
    )
  }
  return (
    <form className="card narrow" onSubmit={(e) => { e.preventDefault(); link.mutate({ password }, { onSuccess: () => setPassword('') }) }}>
      <h2>Google</h2>
      <p className="muted">Ligue sua conta Google para entrar sem digitar a senha.</p>
      {me.hasPassword && <PasswordField label="Senha atual" value={password} onChange={setPassword} />}
      <ErrorBox error={link.error} />
      <GoogleButton label="Ligar o Google" busy={link.isPending} />
    </form>
  )
}

function PasswordCard({ me }: { me: User }) {
  const change = useChangePassword()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    change.mutate({ current, new: next }, { onSuccess: () => { setCurrent(''); setNext('') } })
  }
  return (
    <form className="card narrow" onSubmit={onSubmit}>
      <h2>{me.hasPassword ? 'Trocar senha' : 'Criar senha'}</h2>
      {me.hasPassword
        ? <PasswordField label="Senha atual" value={current} onChange={setCurrent} />
        : <p className="muted">Sua conta entra só pelo Google. Com uma senha, dá para entrar dos dois jeitos.</p>}
      <PasswordField label="Nova senha" value={next} onChange={setNext} isNew />
      <ErrorBox error={change.error} />
      {change.isSuccess && <p className="ok" role="status">Senha salva.</p>}
      <button disabled={change.isPending}>Salvar senha</button>
    </form>
  )
}
