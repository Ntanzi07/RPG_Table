import { ArrowLeftRight, BookOpen, Castle, Crown, House, LogOut, Monitor, ScrollText, ShieldUser, UserRound } from 'lucide-react'
import { GiDiceTwentyFacesTwenty } from 'react-icons/gi'
import { NavLink, Outlet, useNavigate } from 'react-router'
import { useCampaign, useHealth, useLogout, useMe } from '../api/hooks'
import { Avatar } from '../components/Avatar'
import { FocusImage } from '../components/FocusImage'
import { campaignPath, tablePath } from '../pages/world/kinds'

// Marca do app. O d20 é "coisa do jogo", por isso vem do Game Icons (DESIGN.md §4).
function Brand() {
  return (
    <NavLink to="/" end className="brand" aria-label="RPG Table — início">
      <GiDiceTwentyFacesTwenty aria-hidden />
      <span>RPG Table</span>
    </NavLink>
  )
}

// Moldura das telas logadas.
// .mainnav fica no topo no computador e vira barra de baixo no celular (layout.css).
export function AppLayout() {
  const { data: me } = useMe()
  const campaign = useCampaign()
  const logout = useLogout()
  const nav = useNavigate()
  const role = campaign ? (campaign.master ? 'mestre' : 'jogador') : me?.isAdmin ? 'admin' : ''

  return (
    <div className="app">
      <header className="topbar">
        <Brand />
        <nav className="mainnav" aria-label="Principal">
          <NavLink to="/" end><House aria-hidden /><span>Início</span></NavLink>
          <NavLink to="/fichas"><ScrollText aria-hidden /><span>Fichas</span></NavLink>
          <NavLink to="/compendio"><BookOpen aria-hidden /><span>Compêndio</span></NavLink>
          <NavLink to={campaign ? campaignPath(campaign.id) : '/campanhas'}><Castle aria-hidden /><span>Campanha</span></NavLink>
          {campaign?.master && <NavLink to="/mestre"><Crown aria-hidden /><span>Mestre</span></NavLink>}
        </nav>
        <span className="spacer" />
        {/* a campanha em que a pessoa entrou (ADR 0039): clicar troca */}
        {campaign && (
          <NavLink to="/campanhas" end className="campaign-chip" title={`Trocar de campanha (agora: ${campaign.name})`} aria-label={`${campaign.name}: trocar de campanha`}>
            <ArrowLeftRight aria-hidden /><span>{campaign.name}</span>
          </NavLink>
        )}
        <nav className="toolnav" aria-label="Conta e mesa">
          {me?.isAdmin && (
            <NavLink to="/admin" title="Admin" aria-label="Admin">
              <ShieldUser aria-hidden /><span className="label-text">Admin</span>
            </NavLink>
          )}
          {campaign && (
            <a href={tablePath(campaign.id)} target="_blank" rel="noreferrer" title="Abrir a tela da mesa em outra aba" aria-label="Abrir a tela da mesa">
              <Monitor aria-hidden /><span className="label-text">Mesa</span>
            </a>
          )}
          <NavLink to="/conta" title="Minha conta" aria-label={`Minha conta (${me?.username ?? ''})`}>
            {me?.photo ? <Avatar name={me.username} photo={me.photo} crop={me.photoCrop} /> : <UserRound aria-hidden />}
            <span className="who">{me?.username}{role && <small>{role}</small>}</span>
          </NavLink>
          <button type="button" title="Sair" aria-label="Sair" onClick={() => logout.mutate(undefined, { onSuccess: () => nav('/login') })}>
            <LogOut aria-hidden />
          </button>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="app-footer">
        <NavLink to="/creditos">Créditos e licenças</NavLink>
      </footer>
    </div>
  )
}

// Moldura das telas de entrada (setup/login/cadastro): imagem na tela toda, marca à esquerda
// e o formulário num painel de vidro à direita. A imagem se troca em /admin (ADR 0037).
export function AuthLayout() {
  const { data: health } = useHealth()
  const bg = health?.loginImage
  return (
    <div className="auth">
      <div className="auth-bg" aria-hidden>{bg?.url && <FocusImage src={bg.url} focus={bg.focus} />}</div>
      <aside className="auth-side">
        <Brand />
        <div>
          <h1>D&amp;D Table</h1>
          <p className="label auth-tagline">Fichas · compêndio · campanhas · mapa da mesa</p>
          <p className="label">Versão {import.meta.env.VITE_APP_VERSION}</p>
        </div>
      </aside>
      <div className="auth-main">
        <Outlet />
      </div>
    </div>
  )
}
