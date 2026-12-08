// Mapa de rotas: TODAS as telas do app ficam visíveis aqui.
// Descrição de cada uma: docs/telas.md

import { Navigate, createBrowserRouter } from 'react-router'
import type { ReactNode } from 'react'
import { GuestOnly, RequireAuth, RequireCampaign, RequireRole } from './auth/guards'
import { AppLayout, AuthLayout } from './layouts/AppLayout'
import { AccountPage } from './pages/AccountPage'
import { AdminPage } from './pages/admin/AdminPage'
import { ForgotPasswordPage, LoginPage, RegisterPage, SetupPage } from './pages/auth/AuthPages'
import { LevelUpPage } from './pages/characters/LevelUpPage'
import { CharacterListPage } from './pages/characters/CharacterListPage'
import { CharacterPage } from './pages/characters/CharacterPage'
import { EditCharacterPage, WizardPage } from './pages/characters/wizard/WizardPage'
import { CompendiumPage } from './pages/compendium/CompendiumPage'
import { EntryPage } from './pages/compendium/EntryPage'
import { HomePage } from './pages/HomePage'
import { InvitePage } from './pages/InvitePage'
import { CampaignLayout } from './pages/campaigns/CampaignLayout'
import { CampaignListPage } from './pages/campaigns/CampaignListPage'
import { CampaignOverview } from './pages/campaigns/CampaignOverview'
import { OldWorldRedirect } from './pages/campaigns/redirects'
import { SectionPage } from './pages/campaigns/SectionPage'
import { WorldEditPage, WorldNewPage } from './pages/campaigns/WorldEditPage'
import { WorldEntryPage } from './pages/campaigns/WorldEntryPage'
import { MasterPage } from './pages/master/MasterPages'
import { MapControlPage } from './pages/master/maps/MapControlPage'
import { MapsPage } from './pages/master/maps/MapsPage'
import { MesaEditPage, MesaListPage, MesaNewPage } from './pages/master/mesa/MesaPages'
import { CreditsPage, NotFoundPage } from './pages/OtherPages'
import { TablePage } from './pages/table/TablePage'

const RequireMaster = ({ children }: { children: ReactNode }) =>
  <RequireCampaign><RequireRole role="master">{children}</RequireRole></RequireCampaign>

export const router = createBrowserRouter([
  // Entrada (sem login)
  {
    element: <AuthLayout />,
    children: [
      { path: '/setup', element: <SetupPage /> },
      { path: '/login', element: <GuestOnly><LoginPage /></GuestOnly> },
      { path: '/cadastro', element: <GuestOnly><RegisterPage /></GuestOnly> },
      { path: '/esqueci-senha', element: <GuestOnly><ForgotPasswordPage /></GuestOnly> },
    ],
  },

  // Tela da mesa: sem menu, tela cheia
  { path: '/mesa', element: <RequireAuth><RequireCampaign><TablePage /></RequireCampaign></RequireAuth> },

  // App (logado)
  {
    element: <RequireAuth><AppLayout /></RequireAuth>,
    children: [
      { path: '/', element: <RequireCampaign><HomePage /></RequireCampaign> },
      { path: '/fichas', element: <CharacterListPage /> },
      { path: '/fichas/nova', element: <WizardPage /> },
      { path: '/fichas/nova/livre', element: <Navigate to="/fichas/nova" replace /> }, // o modo livre saiu do criador
      { path: '/fichas/:id', element: <CharacterPage /> },
      { path: '/fichas/:id/subir-nivel', element: <LevelUpPage /> },
      { path: '/fichas/:id/editar', element: <EditCharacterPage /> },
      { path: '/compendio', element: <CompendiumPage /> },
      { path: '/compendio/:kind/:slug', element: <EntryPage /> },
      // Campanhas: escolher em qual entrar (ADR 0039) e a casa de cada uma, com o mundo por seção (ADR 0029)
      { path: '/campanhas', element: <CampaignListPage /> },
      {
        path: '/campanhas/:cid',
        element: <CampaignLayout />,
        children: [
          { index: true, element: <CampaignOverview /> },
          { path: 'nova', element: <RequireRole role="master"><WorldNewPage /></RequireRole> },
          { path: 'e/:slug', element: <WorldEntryPage /> },
          { path: 'e/:slug/editar', element: <RequireRole role="master"><WorldEditPage /></RequireRole> },
          { path: ':secao', element: <SectionPage /> },
        ],
      },
      { path: '/mundo', element: <OldWorldRedirect /> },
      { path: '/mundo/:slug', element: <OldWorldRedirect /> },
      { path: '/conta', element: <AccountPage /> },
      { path: '/convidar', element: <InvitePage /> },
      { path: '/creditos', element: <CreditsPage /> },
      { path: '/mestre', element: <RequireMaster><MasterPage /></RequireMaster> },
      { path: '/mestre/conteudo', element: <RequireMaster><MesaListPage /></RequireMaster> },
      { path: '/mestre/conteudo/novo/:kind', element: <RequireMaster><MesaNewPage /></RequireMaster> },
      { path: '/mestre/conteudo/:kind/:slug/editar', element: <RequireMaster><MesaEditPage /></RequireMaster> },
      { path: '/mestre/jogo', element: <Navigate to="/mestre" replace /> }, // a tela de jogo virou o painel da sessão
      { path: '/mestre/campanhas', element: <Navigate to="/campanhas" replace /> },
      { path: '/mestre/mapas', element: <RequireMaster><MapsPage /></RequireMaster> },
      { path: '/mestre/mapas/:id', element: <RequireMaster><MapControlPage /></RequireMaster> },
      { path: '/admin', element: <RequireRole role="admin"><AdminPage /></RequireRole> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
