import { useState, type FormEvent } from 'react'
import { useChangePassword, useMe } from '../api/hooks'
import { ErrorBox, Field, Page } from '../components/common'

// /conta — dados da conta e troca de senha.
export function AccountPage() {
  const { data: me } = useMe()
  const change = useChangePassword()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    change.mutate({ current, new: next }, { onSuccess: () => { setCurrent(''); setNext('') } })
  }

  const roles = [me?.isAdmin && 'admin', me?.isMaster && 'mestre'].filter(Boolean).join(' e ') || 'jogador'

  return (
    <Page title="Minha conta">
      <p>Usuário: <strong>{me?.username}</strong> — papel: <strong>{roles}</strong></p>
      <form className="card narrow" onSubmit={onSubmit}>
        <h2>Trocar senha</h2>
        <Field label="Senha atual">
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="Nova senha" hint="mínimo 4 caracteres">
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <ErrorBox error={change.error} />
        {change.isSuccess && <p className="ok">Senha alterada.</p>}
        <button disabled={change.isPending}>Salvar</button>
      </form>
    </Page>
  )
}
