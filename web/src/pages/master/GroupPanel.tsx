import { ArrowUpCircle, MapPin, Moon, Sunrise, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { useGame } from '../../api/hooks'
import type { OnlineUser } from '../../api/socket'
import type { CharacterFull, Token } from '../../api/types'
import { ErrorBox, Loading } from '../../components/common'
import { HeroCard } from './HeroCard'

// Como o grupo conversa com o mapa aberto; ausente quando não há mapa no palco.
export type GroupOnMap = {
  tokens: Token[]
  selected: Token | null
  onPlace: (heroes: CharacterFull[]) => void
  onFocus: (t: Token) => void
}

// Aba "Grupo": os heróis da campanha (PV, condições, descanso, nível) e pôr cada um no mapa.
export function GroupPanel({ online, map }: { online: OnlineUser[]; map?: GroupOnMap }) {
  const game = useGame()
  const heroes = game.data?.heroes ?? []
  const [busy, setBusy] = useState(false)
  const [partyError, setPartyError] = useState<unknown>(null)
  // dono conectado = alguém online com o mesmo nome do dono da ficha (o mestre também pode ter herói)
  const onlineNames = new Set(online.map((u) => u.username))
  const tokenOf = (h: CharacterFull) => map?.tokens.find((t) => t.characterId === h.id)
  const missing = map ? heroes.filter((h) => !tokenOf(h)) : []

  const canLevel = heroes.filter((h) => h.computed.level < 20)

  // Para o grupo: um pedido por herói (cada um com a regra do servidor).
  async function forEach(list: CharacterFull[], run: (h: CharacterFull) => Promise<unknown>) {
    setBusy(true)
    setPartyError(null)
    try {
      for (const h of list) await run(h)
    } catch (e) {
      setPartyError(e)
    } finally {
      await game.refetch()
      setBusy(false)
    }
  }

  const partyRest = (rest: 'short' | 'long') => forEach(heroes, (h) => api.patch(`/api/characters/${h.id}/session`, { rest }))
  const partyLevelUp = () => forEach(canLevel, (h) => api.post(`/api/characters/${h.id}/level-up`, {}))

  return (
    <>
      {heroes.length > 0 && (
        <div className="panel-actions">
          {map && missing.length > 1 && (
            <button type="button" className="primary wide" onClick={() => map.onPlace(missing)}>
              <UsersRound size={16} aria-hidden />Pôr o grupo no mapa ({missing.length})
            </button>
          )}
          <button type="button" disabled={busy}
            onClick={() => confirm('Descanso curto para o grupo: bruxos recuperam os espaços de magia. Os dados de vida cada jogador gasta na própria ficha. Confirmar?') && partyRest('short')}>
            <Sunrise size={16} aria-hidden />Descanso curto
          </button>
          <button type="button" disabled={busy}
            onClick={() => confirm('Descanso longo para TODOS os heróis da campanha?') && partyRest('long')}>
            <Moon size={16} aria-hidden />Descanso longo
          </button>
          {heroes.length > 1 && (
            <button type="button" className="wide" disabled={busy || canLevel.length === 0}
              onClick={() => confirm(`Subir um nível?\n\n${canLevel.map((h) => `${h.name}: ${h.computed.level} → ${h.computed.level + 1}`).join('\n')}\n\nOs PV máximos sobem; cada jogador escolhe o resto na ficha.`) && partyLevelUp()}>
              <ArrowUpCircle size={16} aria-hidden />Subir o grupo de nível
            </button>
          )}
        </div>
      )}
      {game.isLoading && <Loading />}
      <ErrorBox error={game.error ?? partyError} />
      {game.data && heroes.length === 0 && (
        <p className="muted">Nenhum herói nesta campanha ainda. <Link to={`/campanhas/${game.data.campaign.id}`}>Adicione os jogadores</Link>; cada um cria ou traz a própria ficha.</p>
      )}
      {heroes.map((h) => {
        const token = tokenOf(h)
        return (
          <HeroCard key={h.id} h={h} conditions={game.data!.conditions} online={onlineNames.has(h.ownerName)}
            selected={!!token && map?.selected?.id === token.id}
            mapAction={map && (token
              ? <button type="button" className="ghost small-btn" onClick={() => map.onFocus(token)}><MapPin size={14} aria-hidden />Achar no mapa</button>
              : <button type="button" className="small-btn" onClick={() => map.onPlace([h])}><MapPin size={14} aria-hidden />Pôr no mapa</button>)} />
        )
      })}
    </>
  )
}
