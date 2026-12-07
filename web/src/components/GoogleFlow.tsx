// Entrar com Google por código (ADR 0035): mostra o código, abre google.com/device e fica
// perguntando ao servidor até a pessoa confirmar. Funciona sem domínio e sem HTTPS.
import { Check, Copy, ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FcGoogle } from 'react-icons/fc'
import { api, ApiError } from '../api/client'
import { useGoogleFinish } from '../api/hooks'
import type { GoogleStart, GoogleStatus, User } from '../api/types'
import { ErrorBox, Field } from './common'
import { PasswordField } from './PasswordField'

export function GoogleButton({ label, busy, onClick }: { label: string; busy?: boolean; onClick?: () => void }) {
  return (
    <button type={onClick ? 'button' : 'submit'} className="google-button" disabled={busy} onClick={onClick}>
      <FcGoogle size={20} aria-hidden />{busy ? 'Abrindo…' : label}
    </button>
  )
}

// start: o pedido já feito (POST /api/google/start ou /api/me/google).
export function GoogleFlow({ start, onDone, onCancel }: {
  start: GoogleStart; onDone: (u: User) => void; onCancel: () => void
}) {
  const [found, setFound] = useState<GoogleStatus>()
  const [error, setError] = useState<unknown>()
  const [copied, setCopied] = useState(false)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })

  useEffect(() => {
    let timer = 0
    let off = false
    async function ask() {
      try {
        const st = await api.post<GoogleStatus>('/api/google/poll', { id: start.id })
        if (off) return
        if (st.status === 'ok' && st.user) return done.current(st.user)
        if (st.status === 'new') return setFound(st)
      } catch (err) {
        if (off) return
        // resposta do servidor = acabou; rede caiu (trocou de aplicativo) ou 5xx = tenta de novo
        if (err instanceof ApiError && err.status < 500) return setError(err)
      }
      timer = window.setTimeout(ask, start.interval * 1000 + 300)
    }
    timer = window.setTimeout(ask, start.interval * 1000)
    return () => { off = true; clearTimeout(timer) }
  }, [start])

  if (found) return <GoogleNewAccount id={start.id} found={found} onDone={onDone} onCancel={onCancel} />
  if (error) {
    return (
      <div className="google-flow">
        <h2>Entrar com Google</h2>
        <ErrorBox error={error} />
        <button type="button" onClick={onCancel}>Voltar</button>
      </div>
    )
  }
  return (
    <div className="google-flow">
      <h2>Confirme no Google</h2>
      <p className="muted">Abra a página do Google, cole este código e escolha sua conta. Depois volte aqui.</p>
      <output className="google-code" aria-label="Código para o Google">{start.code}</output>
      <a className="button primary" href={start.url} target="_blank" rel="noreferrer" onClick={() => setCopied(copyText(start.code))}>
        <Copy size={16} aria-hidden />Copiar código e abrir o Google<ExternalLink size={16} aria-hidden />
      </a>
      <p className="muted">Ou, em outro aparelho: <strong>{start.url.replace(/^https?:\/\/(www\.)?/, '')}</strong></p>
      <p role="status">{copied ? <><Check size={16} aria-hidden /> Código copiado. Esperando você confirmar…</> : 'Esperando você confirmar…'}</p>
      <p className="muted">Nunca digite no Google um código que outra pessoa mandou: ela entraria na sua conta daqui.</p>
      <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
    </div>
  )
}

// Conta Google que o servidor ainda não conhece: criar conta ou ligar à que já existe.
function GoogleNewAccount({ id, found, onDone, onCancel }: {
  id: string; found: GoogleStatus; onDone: (u: User) => void; onCancel: () => void
}) {
  const [existing, setExisting] = useState(!!found.emailTaken)
  const [username, setUsername] = useState(found.emailTaken ? found.email ?? '' : (found.name ?? '').replaceAll('@', '').slice(0, 32).trim())
  const [password, setPassword] = useState('')
  const finish = useGoogleFinish()
  function onSubmit(e: FormEvent) {
    e.preventDefault()
    finish.mutate({ id, username, password: existing ? password : '' }, { onSuccess: (st) => st.user && onDone(st.user) })
  }
  return (
    <form className="google-flow" onSubmit={onSubmit}>
      <h2>Primeira vez com Google</h2>
      <p className="muted">
        {found.emailTaken ? <>Já existe uma conta com <strong>{found.email}</strong>. Entre com a senha dela uma vez para ligar o Google.</>
          : <>Você confirmou como <strong>{found.email || found.name}</strong>.</>}
      </p>
      <div className="chips" role="group" aria-label="Conta">
        <button type="button" aria-pressed={!existing} className={existing ? '' : 'active'} onClick={() => { setExisting(false); finish.reset() }}>Criar conta</button>
        <button type="button" aria-pressed={existing} className={existing ? 'active' : ''} onClick={() => { setExisting(true); finish.reset() }}>Já tenho conta</button>
      </div>
      <Field label={existing ? 'Usuário ou e-mail' : 'Nome de usuário'} hint={existing ? undefined : 'é como a mesa vai ver você'}>
        <input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={2} maxLength={existing ? undefined : 32}
          autoComplete="username" autoCapitalize="none" />
      </Field>
      {existing && <PasswordField label="Senha" value={password} onChange={setPassword} />}
      <ErrorBox error={finish.error} />
      <button type="submit" className="primary" disabled={finish.isPending}>{existing ? 'Ligar e entrar' : 'Criar conta e entrar'}</button>
      <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
    </form>
  )
}

// navigator.clipboard só existe com HTTPS; a mesa roda em HTTP, então vai pelo jeito antigo.
function copyText(text: string): boolean {
  const el = document.createElement('textarea')
  el.value = text
  el.style.position = 'fixed'
  el.style.opacity = '0'
  document.body.append(el)
  el.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    el.remove()
  }
}
