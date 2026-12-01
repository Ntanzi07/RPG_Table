import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useLogin, useRegister, useSetup } from '../../api/hooks'
import { ErrorBox, Field } from '../../components/common'

// As três telas de entrada usam o mesmo formulário (usuário + senha).
function CredentialsForm({
  title, intro, submit, mutation, footer,
}: {
  title: string
  intro?: string
  submit: string
  mutation: ReturnType<typeof useLogin>
  footer?: React.ReactNode
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const nav = useNavigate()
  const [params] = useSearchParams()

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    mutation.mutate({ username, password }, { onSuccess: () => nav(params.get('next') || '/') })
  }

  return (
    <form onSubmit={onSubmit}>
      <h2>{title}</h2>
      {intro && <p className="muted">{intro}</p>}
      <Field label="Nome de usuário">
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" />
      </Field>
      <Field label="Senha" hint="mínimo 4 caracteres">
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </Field>
      <ErrorBox error={mutation.error} />
      <button type="submit" disabled={mutation.isPending}>{submit}</button>
      {footer}
    </form>
  )
}

// /setup — primeiro acesso: cria o admin (que também começa como mestre).
export function SetupPage() {
  return (
    <CredentialsForm
      title="Primeiro acesso"
      intro="Crie a conta de admin. Ela também começa como mestre — dá para passar o papel de mestre depois."
      submit="Criar admin"
      mutation={useSetup()}
    />
  )
}

// /login
export function LoginPage() {
  return (
    <CredentialsForm
      title="Entrar"
      submit="Entrar"
      mutation={useLogin()}
      footer={<p className="muted">Primeira vez? <Link to="/cadastro">Criar conta</Link></p>}
    />
  )
}

// /cadastro — cadastro aberto (ADR 0010).
export function RegisterPage() {
  return (
    <CredentialsForm
      title="Criar conta"
      intro="Sua conta serve para guardar suas fichas."
      submit="Criar conta"
      mutation={useRegister()}
      footer={<p className="muted">Já tem conta? <Link to="/login">Entrar</Link></p>}
    />
  )
}
