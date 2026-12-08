import { useInvite } from '../lib/invite'
import { QRCode } from './QRCode'

// Cartão de convite: QR + endereço. Usado na tela de espera da mesa e em /convidar.
export function InviteCard({ size = 240, dark = false }: { size?: number; dark?: boolean }) {
  const inv = useInvite()
  if (inv.problem) return <InviteProblem docker={inv.problem === 'docker'} />
  if (!inv.url) return null
  return (
    <div className={`invite ${dark ? 'dark' : ''}`}>
      <QRCode value={inv.url} size={size} />
      <p className="big">{inv.url}</p>
      <small>aponte a câmera do celular · mesma rede Wi-Fi</small>
      {inv.others.length > 0 && (
        <details>
          <summary>outros endereços</summary>
          <ul>{inv.others.map((u) => <li key={u}>{u}</li>)}</ul>
        </details>
      )}
    </div>
  )
}

function InviteProblem({ docker }: { docker: boolean }) {
  return (
    <div className="invite warn-box">
      <p><strong>⚠ Não sei o endereço deste computador na rede.</strong></p>
      {docker
        ? <p>No Docker o servidor não enxerga o IP do notebook. Coloque no <code>.env</code>:</p>
        : <p>Defina o endereço no <code>.env</code>:</p>}
      <pre>PUBLIC_URL=http://192.168.0.10</pre>
      <p className="muted">Troque pelo IP do notebook (Linux: <code>ip -4 a</code> · Windows: <code>ipconfig</code>) e rode
        <code> docker compose up -d</code>. Ou abra esta tela pelo IP em vez de "localhost".</p>
    </div>
  )
}
