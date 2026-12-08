// Hooks de dados com TanStack Query (ADR 0014).
// O Query guarda as respostas em cache por "chave", evita requisições
// repetidas e recarrega o que ficou velho depois de uma alteração.

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { campaignId, setCampaignId, useCampaignId, useContentCampaign } from '../lib/campaign'
import { api } from './client'
import type {
  CombatOp,
  ImageFocus,
  MapData,
  Progression,
  FogOp,
  FogRun,
  MapDetail,
  MapListItem, Member, PhotoChange, SceneItem,
  NewToken,
  TableState,
  Token,
  TokenPatch,
  WorldEntry,
  WorldInput,
  WorldItem,
  MapSettings,
  MapView,
  BuilderOptions,
  GoogleStart, GoogleStatus,
  Campaign, CharacterFull, CharacterPublic, Computed, Entry, Health, KindCount, SearchResult, SessionOp, Sheet, StagePlace, User,
} from './types'

// ---------- sessão ----------
export const useHealth = () => useQuery({ queryKey: ['health'], queryFn: () => api.get<Health>('/api/health') })

export const useMe = () =>
  useQuery({ queryKey: ['me'], queryFn: () => api.get<User>('/api/me'), retry: false, staleTime: 60_000 })

// username: no login e no "esqueci a senha" vale também o e-mail (ADR 0034)
type Credentials = { username: string; password: string; email?: string; code?: string }

function useAuthMutation(path: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (c: Credentials) => api.post<User>(path, c),
    onSuccess: (user) => {
      qc.setQueryData(['me'], user)
      qc.invalidateQueries({ queryKey: ['health'] })
    },
  })
}
export const useLogin = () => useAuthMutation('/api/login')
export const useRegister = () => useAuthMutation('/api/register')
export const useSetup = () => useAuthMutation('/api/setup')
export const useResetPassword = () => useAuthMutation('/api/password/reset') // com o código do e-mail; já entra
export const useForgotPassword = () =>
  useMutation({ mutationFn: (b: { username: string }) => api.post('/api/password/forgot', b) })

// Login com Google por código (ADR 0035); quem usa é o GoogleFlow.
export const useGoogleStart = () => useMutation({ mutationFn: () => api.post<GoogleStart>('/api/google/start') })
export const useGoogleLink = () =>
  useMutation({ mutationFn: (b: { password: string }) => api.post<GoogleStart>('/api/me/google', b) })
export const useGoogleFinish = () =>
  useMutation({ mutationFn: (b: { id: string; username: string; password: string }) => api.post<GoogleStatus>('/api/google/finish', b) })
export function useGoogleUnlink() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: () => api.del<User>('/api/me/google'), onSuccess: (u) => qc.setQueryData(['me'], u) })
}

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.post('/api/logout'),
    onSuccess: () => {
      setCampaignId(null)
      qc.clear() // esquece tudo que era do usuário anterior
    },
  })
}

export function useChangePassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: { current: string; new: string }) => api.put('/api/me/password', b),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }), // conta do Google passa a ter senha
  })
}

export function useChangeEmail() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: { email: string; password: string }) => api.put<User>('/api/me/email', b),
    onSuccess: (user) => {
      qc.setQueryData(['me'], user)
      qc.invalidateQueries({ queryKey: ['users'] })
    },
  })
}

// Sai da conta nos outros aparelhos; este continua dentro.
export const useLogoutOthers = () => useMutation({ mutationFn: () => api.del<{ closed: number }>('/api/me/sessions') })

export function photoForm({ file, crop }: PhotoChange) {
  const fd = new FormData()
  if (file) fd.append('photo', file)
  fd.append('crop', JSON.stringify(crop))
  return fd
}

// Nome e foto aparecem nas fichas, nos participantes e no admin.
export function useProfile() {
  const qc = useQueryClient()
  const onSuccess = (user: User) => {
    qc.setQueryData(['me'], user)
    for (const key of ['users', 'members', 'campaigns', 'characters']) qc.invalidateQueries({ queryKey: [key] })
  }
  return {
    rename: useMutation({ mutationFn: (username: string) => api.put<User>('/api/me/name', { username }), onSuccess }),
    setPhoto: useMutation({
      mutationFn: (v: PhotoChange) => api.post<User>('/api/me/photo', photoForm(v)),
      onSuccess,
    }),
    removePhoto: useMutation({ mutationFn: () => api.del<User>('/api/me/photo'), onSuccess }),
  }
}

// ---------- admin ----------
// Fundo da tela de entrada (ADR 0037); sem arquivo, muda só o enquadramento.
export function useLoginImage() {
  const qc = useQueryClient()
  const onSuccess = () => qc.invalidateQueries({ queryKey: ['health'] })
  return {
    save: useMutation({
      mutationFn: (v: { file: File | null; focus: ImageFocus }) => {
        const fd = new FormData()
        for (const [k, n] of Object.entries(v.focus)) fd.append(k, String(n))
        if (v.file) fd.append('image', v.file)
        return api.put('/api/login-image', fd)
      },
      onSuccess,
    }),
    remove: useMutation({ mutationFn: () => api.del('/api/login-image'), onSuccess }),
  }
}
export const useTestMail = () => useMutation({ mutationFn: () => api.post('/api/mail/test') })
export const useUsers = () => useQuery({ queryKey: ['users'], queryFn: () => api.get<User[]>('/api/users') })

export type AdminCampaign = { id: string; name: string; masterId: string | null; masterName: string }
export const useAdminCampaigns = () =>
  useQuery({ queryKey: ['admin-campaigns'], queryFn: () => api.get<AdminCampaign[]>('/api/admin/campaigns') })

export function useAdminActions() {
  const qc = useQueryClient()
  const done = () => {
    qc.invalidateQueries({ queryKey: ['users'] })
    qc.invalidateQueries({ queryKey: ['admin-campaigns'] })
    qc.invalidateQueries({ queryKey: ['campaigns'] })
  }
  return {
    setMaster: useMutation({
      mutationFn: (v: { campaign: string; userId: string }) => api.put(`/api/admin/campaigns/${v.campaign}/master`, { userId: v.userId }),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.del(`/api/users/${id}`), onSuccess: done }),
    resetPassword: useMutation({
      mutationFn: (v: { id: string; password: string }) => api.put(`/api/users/${v.id}/password`, { password: v.password }),
    }),
  }
}

// ---------- compêndio ----------
// Tudo aqui depende da campanha (pacotes ligados e conteúdo da mesa, ADR 0040): ela entra na
// chave do cache e no endereço. 1 min de validade: o mestre pode ligar um pacote durante o jogo.
const CONTENT_STALE = 60_000

// Mudou o conteúdo ou os pacotes: listas, entradas, opções do criador e cálculos podem mudar.
const contentChanged = (qc: QueryClient) => {
  for (const key of ['compendium', 'builder', 'progression', 'preview', 'characters']) qc.invalidateQueries({ queryKey: [key] })
}

export function useKinds(source = '') {
  const campaign = useContentCampaign()
  return useQuery({
    queryKey: ['compendium', campaign, 'kinds', source],
    queryFn: () => api.get<KindCount[]>(`/api/compendium/kinds?${new URLSearchParams({ campaign, source })}`),
    placeholderData: keepPreviousData,
    staleTime: CONTENT_STALE,
  })
}

export function useCompendiumSearch(p: {
  kind?: string; q?: string; source?: string; limit?: number; offset?: number
  filters?: Record<string, string> // filtros por tipo (?school=&level=&cr_min=…), ver compendium/filters.go
}) {
  const campaign = useContentCampaign()
  const qs = new URLSearchParams({ campaign })
  if (p.kind) qs.set('kind', p.kind)
  if (p.source) qs.set('source', p.source)
  if (p.q) qs.set('q', p.q)
  for (const [k, v] of Object.entries(p.filters ?? {})) if (v) qs.set(k, v)
  qs.set('limit', String(p.limit ?? 50))
  qs.set('offset', String(p.offset ?? 0))
  return useQuery({
    queryKey: ['compendium', campaign, 'search', p],
    queryFn: () => api.get<SearchResult>(`/api/compendium?${qs}`),
    placeholderData: keepPreviousData, // mantém a lista anterior enquanto digita
    staleTime: CONTENT_STALE,
  })
}

// Todas as entradas de um tipo (para selects: raças, classes...). Os tipos usados
// em selects são pequenos (< 250), então uma página grande resolve.
// Opções dos filtros de um tipo, com contagem: {school: [{value, total}], …}
export type FacetOption = { value: string; total: number }
export function useFacets(kind: string, source = '') {
  const campaign = useContentCampaign()
  return useQuery({
    queryKey: ['compendium', campaign, 'facets', kind, source],
    queryFn: () => api.get<Record<string, FacetOption[]>>(`/api/compendium/facets?${new URLSearchParams({ campaign, kind, source })}`),
    enabled: !!kind,
    staleTime: CONTENT_STALE,
  })
}

export const useKindList = (kind: string) => useCompendiumSearch({ kind, limit: 200 })

export function useEntry(kind: string, slug: string, enabled = true) {
  const campaign = useContentCampaign()
  return useQuery({
    queryKey: ['compendium', campaign, 'entry', kind, slug],
    queryFn: () => api.get<Entry>(`/api/compendium/${kind}/${slug}?${new URLSearchParams({ campaign })}`),
    enabled: enabled && !!kind && !!slug,
    staleTime: Infinity, // o texto de uma magia não muda durante o jogo
  })
}

// Todos os pacotes (SRD, Common Pack, Original, livros do Open5e, mesa); enabled = ligado nesta campanha.
export type Source = { source: string; title: string; enabled: boolean; entries: number; kinds: KindCount[] }
const sourcesKey = (campaign: string) => ['compendium', campaign, 'sources']
export function useSources() {
  const campaign = useContentCampaign()
  return useQuery({
    queryKey: sourcesKey(campaign),
    queryFn: () => api.get<Source[]>(`/api/compendium/sources?${new URLSearchParams({ campaign })}`),
    staleTime: CONTENT_STALE,
  })
}

// Liga/desliga um pacote (mestre). Manda a lista inteira, em fila e a partir do cache já
// mudado: dois cliques rápidos não se desfazem.
export function usePackageActions(campaign: string) {
  const qc = useQueryClient()
  const key = sourcesKey(campaign)
  const mutationKey = ['packages', campaign]
  const refresh = () => { if (qc.isMutating({ mutationKey }) <= 1) contentChanged(qc) }
  return useMutation({
    mutationKey,
    scope: { id: `packages-${campaign}` },
    onMutate: (v: { source: string; on: boolean }) => {
      void qc.cancelQueries({ queryKey: key }, { revert: false })
      qc.setQueryData<Source[]>(key, (old) => old?.map((p) => (p.source === v.source ? { ...p, enabled: v.on } : p)))
    },
    mutationFn: () => {
      const on = (qc.getQueryData<Source[]>(key) ?? []).filter((p) => p.enabled).map((p) => p.source)
      return api.put(`/api/campaigns/${campaign}/packages`, { packages: on })
    },
    onSettled: refresh, // deu erro: volta ao que está no servidor
  })
}

export function useSourceTitle() {
  const { data } = useSources()
  return (src: string) => (src === 'mesa' ? 'conteúdo da mesa' : data?.find((s) => s.source === src)?.title ?? src)
}

export const useCredits = () =>
  useQuery({ queryKey: ['credits'], queryFn: () => api.get<string>('/api/compendium/credits'), staleTime: Infinity })

// ---------- fichas ----------
export const useCharacters = () =>
  useQuery({ queryKey: ['characters'], queryFn: () => api.get<CharacterPublic[]>('/api/characters') })

export const useCharacter = (id: string) =>
  useQuery({
    queryKey: ['characters', id],
    queryFn: () => api.get<CharacterPublic | CharacterFull>(`/api/characters/${id}`),
  })

// Painel de sessão: o servidor aplica (dano, cura, descanso…) e devolve a ficha
// inteira, que entra direto no cache — a tela atualiza sem buscar de novo.
// Painel do mestre: +1 nível na hora (POST /level-up, só mestre). Devolve a ficha completa.
export function useLevelUp() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; class?: string }) => api.post<CharacterFull>(`/api/characters/${v.id}/level-up`, v.class ? { class: v.class } : {}),
    onSuccess: (data) => {
      qc.setQueryData(['characters', data.id], data)
      qc.invalidateQueries({ queryKey: ['game'] })
    },
  })
}

export function useSessionAction(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (op: SessionOp) => api.patch<CharacterFull>(`/api/characters/${id}/session`, op),
    onSuccess: (data) => {
      qc.setQueryData(['characters', id], data)
      qc.invalidateQueries({ queryKey: ['game'] })
    },
  })
}

// Pré-visualização: calcula sem salvar. A chave inclui a ficha inteira, então
// cada mudança gera um novo cálculo (com cache para valores repetidos).
export function usePreview(sheet: Sheet, enabled = true) {
  const campaign = useContentCampaign()
  return useQuery({
    queryKey: ['preview', campaign, sheet],
    queryFn: () => api.post<Computed>(`/api/characters/preview?${new URLSearchParams({ campaign })}`, sheet),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  })
}

// POST devolve {id, computed}; PUT devolve {computed}.
type SaveResult = { id?: string; computed: Computed }

export function useSaveCharacter(id?: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (sheet: Sheet) =>
      id ? api.put<SaveResult>(`/api/characters/${id}`, sheet) : api.post<SaveResult>('/api/characters', sheet),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['characters'] }),
  })
}

// Edição direto na ficha (ADR 0031): PATCH só com os campos do "caderno" (inventário, moedas,
// nome, textos). Otimista: a ficha em cache muda na hora (dois cliques rápidos no + somam certo);
// a resposta traz a ficha recalculada (peso, CA de armadura equipada). Erro → volta e recarrega.
// Os PATCHes da mesma ficha vão em fila (scope), na ordem dos cliques.
export type NotebookPatch = Partial<Pick<Sheet, 'name' | 'alignment' | 'inventory' | 'currency' | 'story' | 'appearance' | 'personality' | 'notes'>>

export function usePatchCharacter(id: string) {
  const qc = useQueryClient()
  const key = ['characters', id]
  const mutationKey = ['patch-character', id]
  const m = useMutation({
    mutationKey,
    // em fila: cada PATCH manda a lista inteira de itens, então a ordem de chegada importa
    scope: { id: `patch-character-${id}` },
    mutationFn: (p: NotebookPatch) => api.patch<CharacterFull>(`/api/characters/${id}`, p),
    // síncrono de propósito: o cache muda dentro do próprio mutate(), antes do próximo clique
    onMutate: (p) => {
      const prev = qc.getQueryData<CharacterFull>(key)
      if (prev) qc.setQueryData<CharacterFull>(key, { ...prev, ...(p.name ? { name: p.name } : {}), sheet: { ...prev.sheet, ...p } })
      void qc.cancelQueries({ queryKey: key }, { revert: false }) // um refetch em voo não desfaz o otimista
      return { prev }
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev)
      qc.invalidateQueries({ queryKey: key })
    },
    onSuccess: (data) => {
      // só a última da fila grava a resposta (as do meio desfariam o otimista das seguintes)
      if (qc.isMutating({ mutationKey }) <= 1) qc.setQueryData(key, data)
      qc.invalidateQueries({ queryKey: ['characters'], exact: true }) // lista de fichas (nome)
      qc.invalidateQueries({ queryKey: ['game'] })
    },
  })
  // apply(fn): monta o PATCH a partir da ficha MAIS RECENTE do cache (não da do último render)
  const apply = (fn: (sheet: Sheet) => NotebookPatch) => {
    const cur = qc.getQueryData<CharacterFull>(key)
    if (cur) m.mutate(fn(cur.sheet))
  }
  return { ...m, apply }
}

export function useDeleteCharacter() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/characters/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['characters'] }),
  })
}

export function useUploadPhoto(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: PhotoChange) => api.post<{ photo: string }>(`/api/characters/${id}/photo`, photoForm(v)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['characters'] }),
  })
}

// Escolhas oferecidas pela combinação raça/classe/antecedente (criador guiado).
// (a subclasse e o nível contam: o Colégio do Conhecimento dá 3 perícias no 3º)
export function useBuilderOptions(p: {
  race: string; subrace: string; class: string; background: string; subclass: string; level: string
}) {
  const campaign = useContentCampaign()
  const qs = new URLSearchParams({ ...p, campaign })
  return useQuery({
    queryKey: ['builder', campaign, p],
    queryFn: () => api.get<BuilderOptions>(`/api/builder/options?${qs}`),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  })
}

// Tabela nível 1–20 da classe (e subclasse). Muda pouco: cache infinito.
export function useProgression(cls: string, subclass: string) {
  const campaign = useContentCampaign()
  return useQuery({
    queryKey: ['progression', campaign, cls, subclass],
    queryFn: () => api.get<Progression>(`/api/builder/progression?${new URLSearchParams({ campaign, class: cls, subclass })}`),
    enabled: !!cls,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  })
}

// ---------- conteúdo da mesa (ADR 0016) ----------
type MesaSave = { kind: string; name: string; data: Record<string, unknown> }
type MesaResult = { entry: Entry; overridesSrd?: boolean }

export function useSaveMesa(id?: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (b: MesaSave) =>
      id ? api.put<MesaResult>(`/api/compendium/mesa/${id}`, b) : api.post<MesaResult>('/api/compendium/mesa', b),
    onSuccess: () => contentChanged(qc),
  })
}

export function useDeleteMesa() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/compendium/mesa/${id}`),
    onSuccess: () => contentChanged(qc),
  })
}

// ---------- mapas e mesa (ADR 0018) ----------
export const useScenes = () => useQuery({ queryKey: ['scenes'], queryFn: () => api.get<SceneItem[]>('/api/table/scenes') })
export const useMaps = () => useQuery({ queryKey: ['maps'], queryFn: () => api.get<MapListItem[]>('/api/maps') })
export const useMap = (id: string) => useQuery({ queryKey: ['maps', id], queryFn: () => api.get<MapDetail>(`/api/maps/${id}`) })

// Estado da mesa. O REST só faz o primeiro carregamento; depois quem mantém
// este cache atualizado é o WebSocket (api/socket.ts). Por isso: nada de
// polling e nada de "refetch" automático — o servidor avisa quando muda.
// 'mesa' = a TV: recebe o que os jogadores veem, mesmo com a conta do mestre (ADR 0048).
export const useTable = (screen: 'mesa' | 'full' = 'full') =>
  useQuery({
    queryKey: ['table', screen],
    queryFn: () => api.get<TableState>(screen === 'mesa' ? '/api/table?screen=mesa' : '/api/table'),
    staleTime: Infinity,
  })

export function useMapActions() {
  const qc = useQueryClient()
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['maps'] })
    qc.invalidateQueries({ queryKey: ['table'] })
  }
  return {
    create: useMutation({ mutationFn: (fd: FormData) => api.post<MapData>('/api/maps', fd), onSuccess: refresh }),
    update: useMutation({
      mutationFn: (v: { id: string; settings: MapSettings }) => api.put<MapData>(`/api/maps/${v.id}`, v.settings),
      onSuccess: refresh,
    }),
    setView: useMutation({
      mutationFn: (v: { id: string; view: MapView }) => api.put(`/api/maps/${v.id}/view`, v.view),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.del(`/api/maps/${id}`), onSuccess: refresh }),
    setActive: useMutation({ mutationFn: (mapId: string | null) => api.put('/api/table/active', { mapId }), onSuccess: refresh }),
    // congelada: os jogadores ficam no mapa de antes enquanto o mestre monta (ADR 0048)
    setFrozen: useMutation({ mutationFn: (frozen: boolean) => api.put('/api/table/frozen', { frozen }), onSuccess: refresh }),
    // cenário = lugar do Mundo com imagem (ADR 0030); tira o mapa da mesa
    setScene: useMutation({
      mutationFn: (sceneId: string) => api.put('/api/table/active', { sceneId }),
      onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ['scenes'] }) },
    }),
  }
}

// Notas da sessão (ADR 0048). A campanha vai na URL: se a aba trocar de campanha com
// um texto por salvar, ele ainda vai para a campanha certa.
export const useSessionNotes = (campaign: string) =>
  useQuery({
    queryKey: ['session-notes', campaign],
    queryFn: () => api.get<{ text: string }>(`/api/session/notes?campaign=${campaign}`),
  })
export function useSaveSessionNotes(campaign: string) {
  const qc = useQueryClient()
  const key = ['session-notes', campaign]
  return useMutation({
    scope: { id: key.join() }, // em fila: o último texto escrito é o que fica
    mutationFn: (text: string) => api.put(`/api/session/notes?campaign=${campaign}`, { text }),
    onMutate: () => qc.cancelQueries({ queryKey: key }), // uma leitura em voo traria o texto velho
    onSuccess: (_r, text) => { qc.setQueryData(key, { text }) },
  })
}
// As notas secretas do que está no palco. Chave 'world': editar uma entrada atualiza aqui.
export const useStagePlaces = (mapId = '', sceneId = '') =>
  useQuery({
    queryKey: ['world', 'stage', mapId, sceneId],
    queryFn: () => api.get<StagePlace[]>(`/api/session/places?map=${mapId}&scene=${sceneId}`),
    enabled: !!(mapId || sceneId),
  })

// Tokens (ADR 0020). Cada mutação devolve a lista nova de tokens do mapa,
// que substitui a do cache — sem precisar buscar o mapa de novo.
export function useTokenActions(mapId: string) {
  const qc = useQueryClient()
  const key = ['maps', mapId]
  const setTokens = (tokens: Token[]) => qc.setQueryData<MapDetail>(key, (old) => (old ? { ...old, tokens } : old))
  return {
    create: useMutation({ mutationFn: (t: NewToken) => api.post<Token[]>(`/api/maps/${mapId}/tokens`, t), onSuccess: setTokens }),
    update: useMutation({
      mutationFn: (v: { id: string; patch: TokenPatch }) => api.patch<Token[]>(`/api/tokens/${v.id}`, v.patch),
      // Otimista: o token já aparece no lugar novo antes do servidor responder.
      // Se der erro, volta como estava.
      onMutate: async (v) => {
        await qc.cancelQueries({ queryKey: key })
        const prev = qc.getQueryData<MapDetail>(key)
        if (prev) setTokens(prev.tokens.map((t) => (t.id === v.id ? { ...t, ...v.patch } : t)))
        return { prev }
      },
      onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
      onSuccess: (tokens, v) => {
        setTokens(tokens)
        if (v.patch.clearInitiative) qc.invalidateQueries({ queryKey: key }) // a vez pode ter passado
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.del<Token[]>(`/api/tokens/${id}`),
      onSuccess: (tokens) => { setTokens(tokens); qc.invalidateQueries({ queryKey: key }) }, // idem
    }),
  }
}

// Combate (ADR 0044): iniciativa, turno e rodada.
export function useCombatActions(mapId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (op: CombatOp) => api.post<{ combatRound: number; turnTokenId: string | null; tokens: Token[] }>(`/api/maps/${mapId}/combat`, op),
    onSuccess: (r) => qc.setQueryData<MapDetail>(['maps', mapId], (old) => (old ? { ...old, ...r } : old)),
  })
}

// Névoa (ADR 0021): cada operação devolve o estado novo da névoa do mapa.
export function useFogActions(mapId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (op: FogOp) => api.post<{ fogEnabled: boolean; fog: FogRun[] }>(`/api/maps/${mapId}/fog`, op),
    onSuccess: (r) => qc.setQueryData<MapDetail>(['maps', mapId], (old) => (old ? { ...old, ...r } : old)),
  })
}

// ---------- mundo (ADR 0023) ----------
// Cada chamada leva a campanha no endereço (ADR 0029), que é a da tela aberta;
// sem ela vale a campanha da aba (o cabeçalho que o client.ts manda).
const worldQS = (campaign?: string, extra: Record<string, string | undefined> = {}) => {
  const qs = new URLSearchParams()
  if (campaign) qs.set('campaign', campaign)
  for (const [k, v] of Object.entries(extra)) if (v) qs.set(k, v)
  const str = qs.toString()
  return str ? `?${str}` : ''
}

export const useWorld = (p: { campaign?: string; kind?: string; q?: string } = {}) => {
  const q = p.q?.trim() || undefined
  return useQuery({
    queryKey: ['world', p.campaign ?? '', 'list', p.kind ?? '', q ?? ''],
    queryFn: () => api.get<WorldItem[]>(`/api/world${worldQS(p.campaign, { kind: p.kind, q })}`),
  })
}
export const useWorldEntry = (campaign: string | undefined, slug: string) =>
  useQuery({
    queryKey: ['world', campaign ?? '', 'entry', slug],
    queryFn: () => api.get<WorldEntry>(`/api/world/${slug}${worldQS(campaign)}`),
  })

export function useWorldActions(campaign?: string) {
  const qc = useQueryClient()
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['world'] })
    qc.invalidateQueries({ queryKey: ['campaigns'] }) // as contagens da lista de campanhas
    qc.invalidateQueries({ queryKey: ['scenes'] }) // as miniaturas do painel do mestre
  }
  const qs = worldQS(campaign)
  return {
    save: useMutation({
      mutationFn: (v: { slug?: string; data: WorldInput }) =>
        v.slug ? api.put<{ slug: string }>(`/api/world/${v.slug}${qs}`, v.data) : api.post<{ slug: string }>(`/api/world${qs}`, v.data),
      onSuccess: refresh,
    }),
    reveal: useMutation({
      mutationFn: (v: { slug: string; revealed: boolean }) => api.patch(`/api/world/${v.slug}${qs}`, { revealed: v.revealed }),
      onSuccess: refresh,
    }),
    // sobe (-1) ou desce (1) na linha do tempo
    move: useMutation({
      mutationFn: (v: { slug: string; dir: -1 | 1 }) => api.post(`/api/world/${v.slug}/move${qs}`, { dir: v.dir }),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (slug: string) => api.del(`/api/world/${slug}${qs}`), onSuccess: refresh }),
    image: useMutation({
      mutationFn: (v: { slug: string; file: File }) => {
        const fd = new FormData()
        fd.append('image', v.file)
        return api.post<{ imageUrl: string }>(`/api/world/${v.slug}/image${qs}`, fd)
      },
      onSuccess: refresh,
    }),
  }
}

// ---------- campanhas (ADR 0028 e 0039) ----------
// Só as minhas. poll: na tela de escolher, a campanha aparece assim que o mestre me adiciona.
export const useCampaigns = (poll = false) =>
  useQuery({
    queryKey: ['campaigns'], queryFn: () => api.get<Campaign[]>('/api/campaigns'),
    staleTime: 60_000, refetchInterval: poll ? 10_000 : false,
  })

// A campanha em que esta aba está, com o meu papel nela (undefined = nenhuma).
export function useCampaign() {
  const id = useCampaignId()
  const { data } = useCampaigns()
  return data?.find((c) => c.id === id)
}

// Entrar numa campanha troca a mesa, os mapas e os heróis: joga fora o que era da outra.
export function useEnterCampaign() {
  const qc = useQueryClient()
  return useCallback((id: string) => {
    if (id === campaignId()) return
    setCampaignId(id)
    for (const key of ['characters', 'maps', 'scenes', 'table', 'game']) qc.resetQueries({ queryKey: [key] })
  }, [qc])
}

export function useCampaignActions() {
  const qc = useQueryClient()
  const refresh = () => {
    for (const key of ['campaigns', 'characters']) qc.invalidateQueries({ queryKey: [key] })
  }
  return {
    create: useMutation({
      mutationFn: (c: { name: string; summary: string }) => api.post<{ id: string }>('/api/campaigns', c),
      // espera a lista nova: quem cria entra direto, e a guarda precisa achar a campanha
      onSuccess: () => qc.invalidateQueries({ queryKey: ['campaigns'] }),
    }),
    update: useMutation({
      mutationFn: ({ id, ...c }: { id: string; name: string; summary: string }) => api.put(`/api/campaigns/${id}`, c),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.del(`/api/campaigns/${id}`), onSuccess: refresh }),
  }
}

export const useMembers = (campaign: string) =>
  useQuery({ queryKey: ['members', campaign], queryFn: () => api.get<Member[]>(`/api/campaigns/${campaign}/members`) })

export function useMemberActions(campaign: string) {
  const qc = useQueryClient()
  const refresh = () => {
    for (const key of ['members', 'campaigns', 'characters', 'game', 'maps']) qc.invalidateQueries({ queryKey: [key] })
  }
  return {
    add: useMutation({ mutationFn: (username: string) => api.post(`/api/campaigns/${campaign}/members`, { username }), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (userId: string) => api.del(`/api/campaigns/${campaign}/members/${userId}`), onSuccess: refresh }),
  }
}

export function useSetCharacterCampaign(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (campaignId: string | null) => api.put(`/api/characters/${id}/campaign`, { campaignId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['characters'] })
      qc.invalidateQueries({ queryKey: ['campaigns'] })
    },
  })
}

// Tela de jogo do mestre: heróis da campanha, cada um como ficha completa.
export type GameState = { campaign: { id: string; name: string }; heroes: CharacterFull[]; conditions: string[] }
export const useGame = () => useQuery({ queryKey: ['game'], queryFn: () => api.get<GameState>('/api/game') })
