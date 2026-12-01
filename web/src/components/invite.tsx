import { useInvite } from '../lib/invite'
import { useInstall } from '../lib/pwa'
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

// Dica de "instalar" o app, conforme o aparelho (ADR 0022).
export function InstallCard() {
  const ins = useInstall()
  if (ins.standalone) return null
  return (
    <div className="card">
      <h3>📲 App no celular</h3>
      {ins.canPrompt ? (
        <button onClick={ins.prompt}>Instalar o RPG Table</button>
      ) : ins.ios ? (
        <p>No Safari: toque em <strong>Compartilhar</strong> (□↑) → <strong>Adicionar à Tela de Início</strong>. Abre em tela cheia, como app.</p>
      ) : (
        <p>No Chrome: menu <strong>⋮</strong> → <strong>Adicionar à tela inicial</strong>.
          {!ins.secure && <small className="muted"> (pela rede de casa, em http, vira um atalho; a instalação completa exige https)</small>}
        </p>
      )}
    </div>
  )
}
