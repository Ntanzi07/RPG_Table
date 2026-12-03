import { Page } from '../components/common'
import { InstallCard, InviteCard } from '../components/invite'

// /convidar — mostra o QR no SEU celular para o próximo jogador escanear.
export function InvitePage() {
  return (
    <Page title="📱 Convidar alguém">
      <p>Quem estiver na mesma rede Wi-Fi aponta a câmera para o código e cai direto no app — aí é só criar a conta.</p>
      <InviteCard size={260} />
      <InstallCard />
    </Page>
  )
}
