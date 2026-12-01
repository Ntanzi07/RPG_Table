// Hooks de dados com TanStack Query (ADR 0014).
// O Query guarda as respostas em cache por "chave", evita requisições
// repetidas e recarrega o que ficou velho depois de uma alteração.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type {
  MapData,
  FogOp,
  FogRun,
  MapDetail,
  MapListItem,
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
  CharacterFull, CharacterPublic, Computed, Entry, Health, KindCount, SearchResult, Sheet, User,
} from './types'

// ---------- sessão ----------
export const useHealth = () => useQuery({ queryKey: ['health'], queryFn: () => api.get<Health>('/api/health') })

export const useMe = () =>
  useQuery({ queryKey: ['me'], queryFn: () => api.get<User>('/api/me'), retry: false, staleTime: 60_000 })

type Credentials = { username: string; password: string }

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

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api.post('/api/logout'),
    onSuccess: () => qc.clear(), // esquece tudo que era do usuário anterior
  })
}

export const useChangePassword = () =>
  useMutation({ mutationFn: (b: { current: string; new: string }) => api.put('/api/me/password', b) })

// ---------- admin ----------
export const useUsers = () => useQuery({ queryKey: ['users'], queryFn: () => api.get<User[]>('/api/users') })

export function useAdminActions() {
  const qc = useQueryClient()
  const done = () => {
    qc.invalidateQueries({ queryKey: ['users'] })
    qc.invalidateQueries({ queryKey: ['me'] })
  }
  return {
    setMaster: useMutation({ mutationFn: (userId: string | null) => api.put('/api/master', { userId }), onSuccess: done }),
    remove: useMutation({ mutationFn: (id: string) => api.del(`/api/users/${id}`), onSuccess: done }),
    resetPassword: useMutation({
      mutationFn: (v: { id: string; password: string }) => api.put(`/api/users/${v.id}/password`, { password: v.password }),
    }),
  }
}

// ---------- compêndio ----------
export const useKinds = () =>
  useQuery({ queryKey: ['compendium', 'kinds'], queryFn: () => api.get<KindCount[]>('/api/compendium/kinds'), staleTime: Infinity })

export function useCompendiumSearch(p: { kind?: string; q?: string; source?: string; limit?: number; offset?: number }) {
  const qs = new URLSearchParams()
  if (p.kind) qs.set('kind', p.kind)
  if (p.source) qs.set('source', p.source)
  if (p.q) qs.set('q', p.q)
  qs.set('limit', String(p.limit ?? 50))
  qs.set('offset', String(p.offset ?? 0))
  return useQuery({
    queryKey: ['compendium', 'search', p],
    queryFn: () => api.get<SearchResult>(`/api/compendium?${qs}`),
    placeholderData: keepPreviousData, // mantém a lista anterior enquanto digita
    staleTime: 5 * 60_000,
  })
}

// Todas as entradas de um tipo (para selects: raças, classes...). Os tipos usados
// em selects são pequenos (< 250), então uma página grande resolve.
export const useKindList = (kind: string) => useCompendiumSearch({ kind, limit: 200 })

export const useEntry = (kind: string, slug: string, enabled = true) =>
  useQuery({
    queryKey: ['compendium', 'entry', kind, slug],
    queryFn: () => api.get<Entry>(`/api/compendium/${kind}/${slug}`),
    enabled: enabled && !!kind && !!slug,
    staleTime: Infinity, // o SRD não muda durante o jogo
  })

// Fontes do compêndio (SRD, livros do Open5e, mesa) com nome legível.
export type Source = { source: string; title: string; entries: number }
export const useSources = () =>
  useQuery({ queryKey: ['compendium', 'sources'], queryFn: () => api.get<Source[]>('/api/compendium/sources'), staleTime: Infinity })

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

// Pré-visualização: calcula sem salvar. A chave inclui a ficha inteira, então
// cada mudança gera um novo cálculo (com cache para valores repetidos).
export const usePreview = (sheet: Sheet, enabled = true) =>
  useQuery({
    queryKey: ['preview', sheet],
    queryFn: () => api.post<Computed>('/api/characters/preview', sheet),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  })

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
    mutationFn: (file: File) => {
      const fd = new FormData()
      fd.append('photo', file)
      return api.post<{ photo: string }>(`/api/characters/${id}/photo`, fd)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['characters'] }),
  })
}

// Escolhas oferecidas pela combinação raça/classe/antecedente (criador guiado).
export function useBuilderOptions(p: { race: string; subrace: string; class: string; background: string }) {
  const qs = new URLSearchParams(p)
  return useQuery({
    queryKey: ['builder', p],
    queryFn: () => api.get<BuilderOptions>(`/api/builder/options?${qs}`),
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
    // Mudou o compêndio: listas, entradas, opções do criador e cálculos podem mudar.
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['compendium'] })
      qc.invalidateQueries({ queryKey: ['builder'] })
      qc.invalidateQueries({ queryKey: ['preview'] })
      qc.invalidateQueries({ queryKey: ['characters'] })
    },
  })
}

export function useDeleteMesa() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.del(`/api/compendium/mesa/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['compendium'] })
      qc.invalidateQueries({ queryKey: ['builder'] })
      qc.invalidateQueries({ queryKey: ['preview'] })
    },
  })
}

// ---------- mapas e mesa (ADR 0018) ----------
export const useMaps = () => useQuery({ queryKey: ['maps'], queryFn: () => api.get<MapListItem[]>('/api/maps') })
export const useMap = (id: string) => useQuery({ queryKey: ['maps', id], queryFn: () => api.get<MapDetail>(`/api/maps/${id}`) })

// Estado da mesa. O REST só faz o primeiro carregamento; depois quem mantém
// este cache atualizado é o WebSocket (api/socket.ts). Por isso: nada de
// polling e nada de "refetch" automático — o servidor avisa quando muda.
export const useTable = () =>
  useQuery({
    queryKey: ['table'],
    queryFn: () => api.get<TableState>('/api/table'),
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
  }
}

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
      onSuccess: setTokens,
    }),
    remove: useMutation({ mutationFn: (id: string) => api.del<Token[]>(`/api/tokens/${id}`), onSuccess: setTokens }),
  }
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
export const useWorld = (p: { kind?: string; q?: string } = {}) => {
  const qs = new URLSearchParams()
  if (p.kind) qs.set('kind', p.kind)
  if (p.q?.trim()) qs.set('q', p.q.trim())
  return useQuery({ queryKey: ['world', 'list', p.kind ?? '', p.q?.trim() ?? ''], queryFn: () => api.get<WorldItem[]>(`/api/world?${qs}`) })
}
export const useWorldEntry = (slug: string) =>
  useQuery({ queryKey: ['world', 'entry', slug], queryFn: () => api.get<WorldEntry>(`/api/world/${slug}`) })

export function useWorldActions() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['world'] })
  return {
    save: useMutation({
      mutationFn: (v: { slug?: string; data: WorldInput }) =>
        v.slug ? api.put<{ slug: string }>(`/api/world/${v.slug}`, v.data) : api.post<{ slug: string }>('/api/world', v.data),
      onSuccess: refresh,
    }),
    reveal: useMutation({
      mutationFn: (v: { slug: string; revealed: boolean }) => api.patch(`/api/world/${v.slug}`, { revealed: v.revealed }),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (slug: string) => api.del(`/api/world/${slug}`), onSuccess: refresh }),
    image: useMutation({
      mutationFn: (v: { slug: string; file: File }) => {
        const fd = new FormData()
        fd.append('image', v.file)
        return api.post<{ imageUrl: string }>(`/api/world/${v.slug}/image`, fd)
      },
      onSuccess: refresh,
    }),
  }
}
