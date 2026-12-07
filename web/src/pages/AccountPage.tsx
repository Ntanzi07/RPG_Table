import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useChangeEmail, useChangePassword, useGoogleLink, useGoogleUnlink, useHealth, useMe } from '../api/hooks'
import type { User } from '../api/types'
import { ErrorBox, Field, Page } from '../components/common'
import { GoogleButton, GoogleFlow } from '../components/GoogleFlow'
import { PasswordField } from '../components/PasswordField'

// /conta — dados da conta, e-mail, senha e Google.
export function AccountPage() {
  const { data: me } = useMe()
  const roles = [me?.isAdmin && 'admin', me?.isMaster && 'mestre'].filter(Boolean).join(' e ') || 'jogador'
  return (
    <Page title="Minha conta">
      <p>Usuário: <strong>{me?.username}</strong> — papel: <strong>{roles}</strong></p>
      <div className="account-cards">
        {me && <EmailCard me={me} />}
        {me && <PasswordCard me={me} />}
        {me && <GoogleCard me={me} />}
      </div>
    </Page>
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
