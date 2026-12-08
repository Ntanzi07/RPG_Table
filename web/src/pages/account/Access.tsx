import { useQueryClient } from '@tanstack/react-query'
import { LogOut, MonitorX } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useChangeEmail, useChangePassword, useGoogleLink, useGoogleUnlink, useHealth, useLogout, useLogoutOthers } from '../../api/hooks'
import type { User } from '../../api/types'
import { ErrorBox, Field } from '../../components/common'
import { GoogleButton, GoogleFlow } from '../../components/GoogleFlow'
import { PasswordField } from '../../components/PasswordField'
import { SettingsRow } from './SettingsRow'

// E-mail, senha, Google e aparelhos conectados.
export function AccessSection({ me }: { me: User }) {
  return (
    <>
      <EmailRow me={me} />
      <PasswordRow me={me} />
      <GoogleRow me={me} />
      <DevicesRow />
    </>
  )
}

// Pede a senha atual: quem troca o e-mail consegue trocar a senha depois (ADR 0034).
function EmailRow({ me }: { me: User }) {
  const change = useChangeEmail()
  const [email, setEmail] = useState(me.email)
  const [password, setPassword] = useState('')
  const changed = email.trim() !== me.email
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    change.mutate({ email, password }, { onSuccess: () => setPassword('') })
  }
  return (
    <SettingsRow title="E-mail" hint={me.email ? 'Serve para entrar e para recuperar a senha.' : 'Sem e-mail, só o admin consegue recuperar sua senha.'}>
      <form onSubmit={onSubmit}>
        <Field label="E-mail">
          <input type="email" value={email} autoComplete="email" onChange={(e) => { setEmail(e.target.value); change.reset() }} />
        </Field>
        {me.hasPassword && changed && <PasswordField label="Senha atual" value={password} onChange={setPassword} />}
        <ErrorBox error={change.error} />
        {change.isSuccess && <p className="ok" role="status">{me.email ? 'E-mail salvo.' : 'E-mail removido.'}</p>}
        <button disabled={change.isPending || !changed}>Salvar e-mail</button>
      </form>
    </SettingsRow>
  )
}

function PasswordRow({ me }: { me: User }) {
  const change = useChangePassword()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    change.mutate({ current, new: next }, { onSuccess: () => { setCurrent(''); setNext('') } })
  }
  return (
    <SettingsRow title="Senha" hint={me.hasPassword ? 'Para trocar, digite a atual e a nova.' : 'Sua conta entra só pelo Google. Com uma senha, dá para entrar dos dois jeitos.'}>
      <form onSubmit={onSubmit}>
        {me.hasPassword && <PasswordField label="Senha atual" value={current} onChange={setCurrent} />}
        <PasswordField label="Nova senha" value={next} onChange={setNext} isNew />
        <ErrorBox error={change.error} />
        {change.isSuccess && <p className="ok" role="status">Senha salva.</p>}
        <button disabled={change.isPending || !next}>{me.hasPassword ? 'Trocar senha' : 'Criar senha'}</button>
      </form>
    </SettingsRow>
  )
}

function GoogleRow({ me }: { me: User }) {
  const { data: health } = useHealth()
  const qc = useQueryClient()
  const link = useGoogleLink()
  const unlink = useGoogleUnlink()
  const [password, setPassword] = useState('')
  if (!health?.googleEnabled && !me.google) return null
  if (me.google) {
    return (
      <SettingsRow title="Google" hint="Ligado: você entra com a sua conta Google.">
        {me.hasPassword
          ? <button type="button" disabled={unlink.isPending} onClick={() => confirm('Desligar o Google? Você passa a entrar só com a senha.') && unlink.mutate()}>Desligar</button>
          : <p className="muted">Para desligar, crie uma senha antes.</p>}
        <ErrorBox error={unlink.error} />
      </SettingsRow>
    )
  }
  return (
    <SettingsRow title="Google" hint="Ligue sua conta Google para entrar sem digitar a senha.">
      {link.data ? (
        <GoogleFlow start={link.data} onCancel={() => link.reset()} onDone={(u) => { link.reset(); qc.setQueryData(['me'], u) }} />
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); link.mutate({ password }, { onSuccess: () => setPassword('') }) }}>
          {me.hasPassword && <PasswordField label="Senha atual" value={password} onChange={setPassword} />}
          <ErrorBox error={link.error} />
          <GoogleButton label="Ligar o Google" busy={link.isPending} />
        </form>
      )}
    </SettingsRow>
  )
}

function DevicesRow() {
  const others = useLogoutOthers()
  const logout = useLogout()
  const nav = useNavigate()
  const n = others.data?.closed
  return (
    <SettingsRow title="Aparelhos conectados" hint="Entrou num celular ou computador que não é seu? Saia de todos os outros de uma vez.">
      <div className="actions">
        <button type="button" disabled={others.isPending} onClick={() => confirm('Sair da conta em todos os outros aparelhos? Este continua conectado.') && others.mutate()}>
          <MonitorX size={16} aria-hidden />Sair dos outros aparelhos
        </button>
        <button type="button" className="ghost" disabled={logout.isPending} onClick={() => logout.mutate(undefined, { onSuccess: () => nav('/login') })}>
          <LogOut size={16} aria-hidden />Sair deste
        </button>
      </div>
      {n !== undefined && <p className="ok" role="status">{n === 0 ? 'Não havia outro aparelho conectado.' : n === 1 ? 'Saiu de 1 aparelho.' : `Saiu de ${n} aparelhos.`}</p>}
      <ErrorBox error={others.error ?? logout.error} />
    </SettingsRow>
  )
}
