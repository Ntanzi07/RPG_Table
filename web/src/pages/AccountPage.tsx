import { Crown, KeyRound, Palette, ScrollText, ShieldUser, Trash2, UserRound, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Navigate, NavLink, useParams } from 'react-router'
import { useCampaigns, useMe, useProfile } from '../api/hooks'
import type { User } from '../api/types'
import { Avatar } from '../components/Avatar'
import { ErrorBox, Field, Page } from '../components/common'
import { PhotoEditor } from '../components/PhotoEditor'
import { AccessSection } from './account/Access'
import { AppearanceSection } from './account/Appearance'
import { MyCampaigns, MyCharacters } from './account/Play'
import { SettingsRow } from './account/SettingsRow'

const SECTIONS: { path: string; name: string; Icon: LucideIcon }[] = [
  { path: '', name: 'Perfil', Icon: UserRound },
  { path: 'acesso', name: 'E-mail e senha', Icon: KeyRound },
  { path: 'aparencia', name: 'Aparência', Icon: Palette },
  { path: 'fichas', name: 'Fichas e campanhas', Icon: ScrollText },
]

// /conta/:secao — as opções à esquerda, uma seção por vez (ADR 0042 e 0046).
export function AccountPage() {
  const { secao = '' } = useParams()
  const { data: me } = useMe()
  const section = SECTIONS.find((x) => x.path === secao)
  if (!section) return <Navigate to="/conta" replace />
  if (!me) return null
  return (
    <Page title="Minha conta">
      <div className="compendium-hub account-hub">
        <div className="compendium-side">
          <nav aria-label="Configurações da conta">
            <ul>
              {SECTIONS.map(({ path, name, Icon }) => (
                <li key={path}>
                  <NavLink to={path ? `/conta/${path}` : '/conta'} end className={({ isActive }) => `side-item ${isActive ? 'active' : ''}`}>
                    <Icon size={18} aria-hidden /><span>{name}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="account-section">
          <h2>{section.name}</h2>
          {secao === '' && <ProfileSection me={me} />}
          {secao === 'acesso' && <AccessSection me={me} />}
          {secao === 'aparencia' && <AppearanceSection />}
          {secao === 'fichas' && <><MyCharacters me={me} /><MyCampaigns /></>}
        </div>
      </div>
    </Page>
  )
}

const countCampaigns = (n: number) => `${n} campanha${n > 1 ? 's' : ''}`

function ProfileSection({ me }: { me: User }) {
  const { setPhoto, removePhoto } = useProfile()
  const { data: campaigns } = useCampaigns()
  const masters = campaigns?.filter((c) => c.master).length ?? 0
  const plays = (campaigns?.length ?? 0) - masters
  return (
    <>
      <div className="profile">
        <Avatar name={me.username} photo={me.photo} crop={me.photoCrop} large />
        <div className="profile-id">
          <strong className="profile-name">{me.username}</strong>
          <span className="muted">{me.email || 'sem e-mail'}</span>
          <span className="profile-roles">
            {me.isAdmin && <span className="badge"><ShieldUser size={12} aria-hidden />admin do site</span>}
            {masters > 0 && <span className="badge"><Crown size={12} aria-hidden />mestre de {countCampaigns(masters)}</span>}
            {plays > 0 && <span className="badge"><UserRound size={12} aria-hidden />jogador em {countCampaigns(plays)}</span>}
          </span>
        </div>
      </div>
      <SettingsRow title="Foto" hint="Aparece no topo do site e para quem joga com você. O retrato do personagem fica na ficha.">
        <div className="actions">
          <PhotoEditor kind="user" noun="foto" name={me.username} photo={me.photo} crop={me.photoCrop} onSave={(v) => setPhoto.mutateAsync(v)} />
          {me.photo && (
            <button type="button" className="ghost" disabled={removePhoto.isPending} onClick={() => removePhoto.mutate()}>
              <Trash2 size={16} aria-hidden />Tirar foto
            </button>
          )}
        </div>
        <ErrorBox error={removePhoto.error} />
      </SettingsRow>
      <NameRow me={me} />
    </>
  )
}

function NameRow({ me }: { me: User }) {
  const { rename } = useProfile()
  const [name, setName] = useState(me.username)
  return (
    <SettingsRow title="Nome" hint={`É como a mesa vê você${me.hasPassword ? ', e também o nome para entrar no site' : ''}.`}>
      <form onSubmit={(e) => { e.preventDefault(); rename.mutate(name, { onSuccess: (u) => setName(u.username) }) }}>
        <Field label="Nome de usuário">
          <input value={name} minLength={2} maxLength={32} required autoComplete="username" autoCapitalize="none" spellCheck={false}
            onChange={(e) => { setName(e.target.value); rename.reset() }} />
        </Field>
        <ErrorBox error={rename.error} />
        {rename.isSuccess && <p className="ok" role="status">Nome salvo.</p>}
        <button disabled={rename.isPending || name.trim() === me.username}>Salvar nome</button>
      </form>
    </SettingsRow>
  )
}
