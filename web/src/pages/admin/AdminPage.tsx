import { useState } from 'react'
import { useAdminActions, useHealth, useLoginImage, useMe, useTestMail, useUsers } from '../../api/hooks'
import type { Health, ImageFocus, User } from '../../api/types'
import { ErrorBox, Loading, Page } from '../../components/common'
import { FocusImage } from '../../components/FocusImage'
import { FocusPicker } from '../../components/FocusPicker'
import { CENTER } from '../../lib/focus'

// /admin — contas e quem é o mestre (ADR 0010). Só o admin.
export function AdminPage() {
  const { data: users, isLoading, error } = useUsers()
  const { data: health } = useHealth()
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

      <MailCard />
      {health && <LoginImageCard saved={health.loginImage} />}

      <section>
        <h2>Contas</h2>
        {isLoading && <Loading />}
        <ErrorBox error={error ?? actions.remove.error} />
        <div className="scroll-x"><table>
          <thead><tr><th>Usuário</th><th>E-mail</th><th>Papel</th><th>Ações</th></tr></thead>
          <tbody>{users?.map((u) => <UserRow key={u.id} u={u} />)}</tbody>
        </table></div>
      </section>
    </Page>
  )
}

// E-mail do "esqueci a senha" (ADR 0034): diz se está ligado e deixa testar.
function MailCard() {
  const { data: health } = useHealth()
  const { data: me } = useMe()
  const test = useTestMail()
  return (
    <section className="card">
      <h2>Envio de e-mail</h2>
      {!health?.mailEnabled ? (
        <p>Desligado: quem esquecer a senha precisa pedir a você. Para ligar, preencha os campos <code>SMTP_</code> no <code>.env</code> e suba de novo.</p>
      ) : (
        <>
          <p>Ligado.{!me?.email && ' Ponha um e-mail em Minha conta para testar.'}</p>
          <button disabled={!me?.email || test.isPending} onClick={() => test.mutate()}>{test.isPending ? 'Enviando…' : 'Enviar teste para mim'}</button>
          {test.isSuccess && <p className="ok" role="status">Enviado para {me?.email}.</p>}
          <ErrorBox error={test.error} />
        </>
      )}
    </section>
  )
}

// Fundo da tela de entrada (ADR 0037).
function LoginImageCard({ saved }: { saved: Health['loginImage'] }) {
  const { save, remove } = useLoginImage()
  const [file, setFile] = useState<File | null>(null)
  const [draft, setDraft] = useState<ImageFocus | null>(null) // null = sem mudança
  const focus = draft ?? saved.focus
  const busy = save.isPending || remove.isPending
  const reset = () => { setFile(null); setDraft(null) }
  const edit = () => { save.reset(); remove.reset() } // some o "salvo" da vez anterior

  return (
    <section className="card">
      <h2>Tela de entrada</h2>
      <p className="muted">{saved.url || file ? 'A imagem de fundo do login e do cadastro.' : 'Sem imagem: o fundo fica liso.'}</p>
      <FocusPicker url={saved.url || undefined} hint="até 5 MB; de preferência deitada" file={file} focus={focus}
        onFile={(f) => { edit(); setFile(f); setDraft(f ? CENTER : null) }} onFocus={(f) => { edit(); setDraft(f) }}
        previews={(src) => (
          <>
            <div className="wide">
              <span className="label">Computador</span>
              <div className="login-preview"><FocusImage src={src} focus={focus} /><span className="auth-glass" /></div>
            </div>
            <div>
              <span className="label">Celular</span>
              <div className="login-preview phone"><FocusImage src={src} focus={focus} /><span className="auth-glass" /></div>
            </div>
          </>
        )} />
      <ErrorBox error={save.error ?? remove.error} />
      {(save.isSuccess || remove.isSuccess) && <p className="ok" role="status">{remove.isSuccess ? 'Imagem removida.' : 'Imagem salva.'}</p>}
      <div className="row compact">
        <button className="primary" disabled={busy || (!file && !draft)}
          onClick={() => { remove.reset(); save.mutate({ file, focus }, { onSuccess: reset }) }}>
          {save.isPending ? 'Salvando…' : 'Salvar imagem'}
        </button>
        {saved.url && (
          <button disabled={busy} onClick={() => { if (confirm('Remover a imagem da tela de entrada?')) { save.reset(); remove.mutate(undefined, { onSuccess: reset }) } }}>
            Remover
          </button>
        )}
      </div>
    </section>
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
      <td>{u.email || <span className="muted">—</span>}</td>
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
