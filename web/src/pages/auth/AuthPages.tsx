import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useForgotPassword, useGoogleStart, useHealth, useLogin, useRegister, useResetPassword, useSetup } from '../../api/hooks'
import { ErrorBox, Field } from '../../components/common'
import { GoogleButton, GoogleFlow } from '../../components/GoogleFlow'
import { PasswordField } from '../../components/PasswordField'

// "Entrar com Google" embaixo do formulário; ao tocar, o passo a passo toma o lugar dele.
// Sem GOOGLE_CLIENT_ID no servidor, mostra só o formulário.
function WithGoogle({ children }: { children: ReactNode }) {
  const { data: health } = useHealth()
  const google = useGoogleStart()
  const qc = useQueryClient()
  const nav = useNavigate()
  const [params] = useSearchParams()
  if (!health?.googleEnabled) return <>{children}</>
  if (google.data) {
    return <GoogleFlow start={google.data} onCancel={() => google.reset()}
      onDone={(u) => { qc.setQueryData(['me'], u); nav(params.get('next') || '/') }} />
  }
  return (
    <div className="auth-options">
      {children}
      <div className="auth-or"><span className="label">ou</span></div>
      <GoogleButton label="Entrar com Google" busy={google.isPending} onClick={() => google.mutate()} />
      <ErrorBox error={google.error} />
    </div>
  )
}

// /login — nome de usuário ou e-mail (ADR 0034).
export function LoginPage() {
  const login = useLogin()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const nav = useNavigate()
  const [params] = useSearchParams()

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    login.mutate({ username, password }, { onSuccess: () => nav(params.get('next') || '/') })
  }
  return (
    <WithGoogle><form onSubmit={onSubmit}>
      <h2>Entrar</h2>
      <Field label="Usuário ou e-mail">
        <input value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus autoComplete="username" autoCapitalize="none" />
      </Field>
      <PasswordField label="Senha" value={password} onChange={setPassword} />
      <ErrorBox error={login.error} />
      <button type="submit" className="primary" disabled={login.isPending}>{login.isPending ? 'Entrando…' : 'Entrar'}</button>
      {/* leva o que já foi digitado */}
      <p className="auth-links"><Link to="/esqueci-senha" state={{ username }}>Esqueci a senha</Link><Link to="/cadastro">Criar conta</Link></p>
    </form></WithGoogle>
  )
}

// Cadastro e primeiro acesso: os mesmos campos.
function NewAccountForm({ title, intro, submit, mutation, footer }: {
  title: string; intro: string; submit: string; mutation: ReturnType<typeof useRegister>; footer?: React.ReactNode
}) {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const nav = useNavigate()

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    mutation.mutate({ username, email, password }, { onSuccess: () => nav('/') })
  }
  return (
    <form onSubmit={onSubmit}>
      <h2>{title}</h2>
      <p className="muted">{intro}</p>
      <Field label="Nome de usuário">
        <input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={2} maxLength={32} autoFocus autoComplete="username" autoCapitalize="none" />
      </Field>
      <Field label="E-mail (opcional)" hint="para recuperar a senha se esquecer">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </Field>
      <PasswordField label="Senha" value={password} onChange={setPassword} isNew />
      <ErrorBox error={mutation.error} />
      <button type="submit" className="primary" disabled={mutation.isPending}>{submit}</button>
      {footer}
    </form>
  )
}

// /setup — primeiro acesso: cria o admin (que também começa como mestre).
export function SetupPage() {
  return (
    <NewAccountForm
      title="Primeiro acesso"
      intro="Crie a conta de admin. Ela também começa como mestre — dá para passar o papel de mestre depois."
      submit="Criar admin"
      mutation={useSetup()}
    />
  )
}

// /cadastro — cadastro aberto (ADR 0010).
export function RegisterPage() {
  return (
    <WithGoogle><NewAccountForm
      title="Criar conta"
      intro="Sua conta serve para guardar suas fichas."
      submit="Criar conta"
      mutation={useRegister()}
      footer={<p className="muted">Já tem conta? <Link to="/login">Entrar</Link></p>}
    /></WithGoogle>
  )
}

// /esqueci-senha — pede o código por e-mail e, na mesma tela, troca a senha (ADR 0034).
export function ForgotPasswordPage() {
  const { data: health } = useHealth()
  const typed = (useLocation().state as { username?: string } | null)?.username ?? ''
  const [username, setUsername] = useState(typed)
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const forgot = useForgotPassword()
  const reset = useResetPassword()
  const nav = useNavigate()
  const back = <p className="muted"><Link to="/login">Voltar para entrar</Link></p>

  if (!health?.mailEnabled) {
    return (
      <form>
        <h2>Esqueci a senha</h2>
        <p>O envio de e-mail não está ligado neste servidor. Peça uma senha nova ao admin.</p>
        {back}
      </form>
    )
  }
  if (!sent) {
    return (
      <form key="ask" onSubmit={(e) => { e.preventDefault(); forgot.mutate({ username }, { onSuccess: () => setSent(true) }) }}>
        <h2>Esqueci a senha</h2>
        <p className="muted">Mandamos um código para o e-mail da sua conta.</p>
        <Field label="Usuário ou e-mail">
          <input value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus autoComplete="username" autoCapitalize="none" />
        </Field>
        <ErrorBox error={forgot.error} />
        <button type="submit" className="primary" disabled={forgot.isPending}>Enviar código</button>
        {back}
      </form>
    )
  }
  return (
    <form key="reset" onSubmit={(e) => { e.preventDefault(); reset.mutate({ username, code, password }, { onSuccess: () => nav('/') }) }}>
      <h2>Digite o código</h2>
      <p className="muted">
        Se <strong>{username}</strong> tem e-mail cadastrado, o código chega em instantes e vale 15 minutos. Olhe também o spam.
        Sem e-mail na conta, peça uma senha nova ao admin.
      </p>
      <Field label="Código" hint="8 números">
        <input value={code} onChange={(e) => setCode(e.target.value)} required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={12} />
      </Field>
      <PasswordField label="Nova senha" value={password} onChange={setPassword} isNew />
      <ErrorBox error={reset.error} />
      <button type="submit" className="primary" disabled={reset.isPending}>Trocar senha e entrar</button>
      <p className="auth-links">
        <button type="button" className="ghost" onClick={() => { setSent(false); setCode(''); reset.reset() }}>Pedir outro código</button>
      </p>
      <p className="muted">Dá para pedir um por minuto.</p>
    </form>
  )
}
