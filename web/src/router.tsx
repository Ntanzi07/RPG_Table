// Mapa de rotas: TODAS as telas do app ficam visíveis aqui.
// Descrição de cada uma: docs/telas.md

import { createBrowserRouter } from 'react-router'
import { GuestOnly, RequireAuth, RequireRole } from './auth/guards'
import { AppLayout, AuthLayout } from './layouts/AppLayout'
import { AccountPage } from './pages/AccountPage'
import { AdminPage } from './pages/admin/AdminPage'
import { LoginPage, RegisterPage, SetupPage } from './pages/auth/AuthPages'
import { CharacterFormPage } from './pages/characters/CharacterFormPage'
import { CharacterListPage } from './pages/characters/CharacterListPage'
import { CharacterPage } from './pages/characters/CharacterPage'
import { WizardPage } from './pages/characters/wizard/WizardPage'
import { CompendiumPage } from './pages/compendium/CompendiumPage'
import { EntryPage } from './pages/compendium/EntryPage'
import { HomePage } from './pages/HomePage'
import { InvitePage } from './pages/InvitePage'
import { WorldEditPage, WorldNewPage } from './pages/world/WorldEditPage'
import { WorldEntryPage } from './pages/world/WorldEntryPage'
import { WorldPage } from './pages/world/WorldPage'
import { MasterPage } from './pages/master/MasterPages'
import { MapControlPage } from './pages/master/maps/MapControlPage'
import { MapsPage } from './pages/master/maps/MapsPage'
import { MesaEditPage, MesaListPage, MesaNewPage } from './pages/master/mesa/MesaPages'
import { CreditsPage, NotFoundPage } from './pages/OtherPages'
import { TablePage } from './pages/table/TablePage'

export const router = createBrowserRouter([
  // Entrada (sem login)
  {
    element: <AuthLayout />,
    children: [
      { path: '/setup', element: <SetupPage /> },
      { path: '/login', element: <GuestOnly><LoginPage /></GuestOnly> },
      { path: '/cadastro', element: <GuestOnly><RegisterPage /></GuestOnly> },
    ],
  },

  // Tela da mesa: sem menu, tela cheia
  { path: '/mesa', element: <RequireAuth><TablePage /></RequireAuth> },

  // App (logado)
  {
    element: <RequireAuth><AppLayout /></RequireAuth>,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/fichas', element: <CharacterListPage /> },
      { path: '/fichas/nova', element: <WizardPage /> },
      { path: '/fichas/nova/livre', element: <CharacterFormPage /> },
      { path: '/fichas/:id', element: <CharacterPage /> },
      { path: '/fichas/:id/editar', element: <CharacterFormPage /> },
      { path: '/compendio', element: <CompendiumPage /> },
      { path: '/compendio/:kind/:slug', element: <EntryPage /> },
      { path: '/mundo', element: <WorldPage /> },
      { path: '/mundo/nova', element: <RequireRole role="master"><WorldNewPage /></RequireRole> },
      { path: '/mundo/:slug', element: <WorldEntryPage /> },
      { path: '/mundo/:slug/editar', element: <RequireRole role="master"><WorldEditPage /></RequireRole> },
      { path: '/conta', element: <AccountPage /> },
      { path: '/convidar', element: <InvitePage /> },
      { path: '/creditos', element: <CreditsPage /> },
      { path: '/mestre', element: <RequireRole role="master"><MasterPage /></RequireRole> },
      { path: '/mestre/conteudo', element: <RequireRole role="master"><MesaListPage /></RequireRole> },
      { path: '/mestre/conteudo/novo/:kind', element: <RequireRole role="master"><MesaNewPage /></RequireRole> },
      { path: '/mestre/conteudo/:kind/:slug/editar', element: <RequireRole role="master"><MesaEditPage /></RequireRole> },
      { path: '/mestre/mapas', element: <RequireRole role="master"><MapsPage /></RequireRole> },
      { path: '/mestre/mapas/:id', element: <RequireRole role="master"><MapControlPage /></RequireRole> },
      { path: '/admin', element: <RequireRole role="admin"><AdminPage /></RequireRole> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
