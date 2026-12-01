import { useState } from 'react'
import { useAdminActions, useMe, useUsers } from '../../api/hooks'
import type { User } from '../../api/types'
import { ErrorBox, Loading, Page } from '../../components/common'

// /admin — contas e quem é o mestre (ADR 0010). Só o admin.
export function AdminPage() {
  const { data: users, isLoading, error } = useUsers()
  const actions = useAdminActions()
  const master = users?.find((u) => u.isMaster)

  return (
    <Page title="Admin">
      <section className="card">
        <h2>Mestre da campanha</h2>
        <p>Mestrando agora: <strong>{master?.username ?? 'ninguém'}</strong></p>
        {master && <button onClick={() => actions.setMaster.mutate(null)}>Ninguém mestra (entre campanhas)</button>}
        <ErrorBox error={actions.setMaster.error} />
      </section>

      <section>
        <h2>Contas</h2>
        {isLoading && <Loading />}
        <ErrorBox error={error ?? actions.remove.error} />
        <table>
          <thead><tr><th>Usuário</th><th>Papel</th><th>Ações</th></tr></thead>
          <tbody>{users?.map((u) => <UserRow key={u.id} u={u} />)}</tbody>
        </table>
      </section>
    </Page>
  )
}

function UserRow({ u }: { u: User }) {
  const { data: me } = useMe()
  const actions = useAdminActions()
  const [pw, setPw] = useState('')
  const [resetting, setResetting] = useState(false)

  return (
    <tr>
      <td>{u.username}{u.id === me?.id && ' (você)'}</td>
      <td>{[u.isAdmin && 'admin', u.isMaster && 'mestre'].filter(Boolean).join(', ') || 'jogador'}</td>
      <td className="actions">
        {!u.isMaster && <button onClick={() => actions.setMaster.mutate(u.id)}>Tornar mestre</button>}
        {resetting ? (
          <span>
            <input placeholder="nova senha" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button onClick={() => actions.resetPassword.mutate({ id: u.id, password: pw }, { onSuccess: () => { setResetting(false); setPw('') } })}>ok</button>
            <ErrorBox error={actions.resetPassword.error} />
          </span>
        ) : <button onClick={() => setResetting(true)}>Resetar senha</button>}
        {!u.isAdmin && (
          <button className="danger" onClick={() => confirm(`Apagar a conta de ${u.username}? As fichas dela também somem.`) && actions.remove.mutate(u.id)}>
            Apagar
          </button>
        )}
      </td>
    </tr>
  )
}
