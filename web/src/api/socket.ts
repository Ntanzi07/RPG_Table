import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import { useCampaignId } from '../lib/campaign'
import type { Cell, MapData, MapView, TableScene, TableState, Token } from './types'

// Mesa em tempo real (ADR 0019). Uma conexão WebSocket por tela que precisa
// dela (a /mesa, a sessão do mestre e a ficha).
//
// O socket NÃO tem estado próprio da mesa: ele só escreve no cache do
// TanStack Query (chave ['table', 'mesa'] na /mesa, que vê como jogador; ['table', 'full'] nas outras). Quem desenha continua lendo useTable().
// Assim o primeiro carregamento (REST) e as atualizações (WS) caem no mesmo lugar.

export type Screen = 'mesa' | 'jogo' | 'ficha'
export type OnlineUser = { userId: string; username: string; master: boolean; screen: string }
export type SocketStatus = 'connecting' | 'online' | 'offline'

type ServerMsg =
  | { type: 'hello'; you: OnlineUser }
  | { type: 'table'; map: MapData | null; tokens: Token[]; scene?: TableScene | null; frozen?: boolean }
  | { type: 'view'; mapId: string; view: MapView }
  | { type: 'drag'; tokenId: string; to: Cell | null }
  | { type: 'presence'; online: OnlineUser[] }
  | { type: 'hero'; characterId: string } // ficha/sessão de um herói mudou (busca de novo pelo REST)

type TableCache = TableState | undefined

// Espera entre tentativas: 0,5 s, 1 s, 2 s, 4 s… até 8 s. Se o notebook
// reiniciar, os celulares e o monitor voltam sozinhos.
const backoff = (attempt: number) => Math.min(8000, 500 * 2 ** attempt)

export function useTableSocket(screen: Screen) {
  const qc = useQueryClient()
  const campaign = useCampaignId() // trocou de campanha → conecta na mesa dela
  const ws = useRef<WebSocket | null>(null)
  const [status, setStatus] = useState<SocketStatus>('connecting')
  const [online, setOnline] = useState<OnlineUser[]>([])
  // Tokens sendo arrastados em OUTRA tela agora (tokenId → quadrado atual).
  const [ghosts, setGhosts] = useState<Record<string, Cell>>({})

  useEffect(() => {
    if (!campaign) return
    let attempt = 0
    let timer: number | undefined
    let stopped = false
    const tableKey = ['table', screen === 'mesa' ? 'mesa' : 'full']

    function connect() {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      const sock = new WebSocket(`${proto}://${location.host}/api/ws?campaign=${campaign}&screen=${screen}`)
      ws.current = sock
      setStatus('connecting')

      sock.onopen = () => {
        attempt = 0
        setStatus('online')
      }
      sock.onmessage = (e) => {
        const msg = JSON.parse(e.data) as ServerMsg
        switch (msg.type) {
          case 'table':
            qc.setQueryData<TableState>(tableKey, { map: msg.map, tokens: msg.tokens, scene: msg.scene ?? null, frozen: !!msg.frozen })
            setGhosts({}) // estado novo e definitivo: some qualquer fantasma
            qc.invalidateQueries({ queryKey: ['maps'] }) // selo "na mesa" da lista do mestre
            qc.invalidateQueries({ queryKey: ['scenes'] })
            break
          case 'view':
            qc.setQueryData<TableCache>(tableKey, (old) =>
              old?.map?.id === msg.mapId ? { ...old, map: { ...old.map, view: msg.view } } : old)
            break
          case 'drag':
            setGhosts((g) => {
              const next = { ...g }
              if (msg.to) next[msg.tokenId] = msg.to
              else delete next[msg.tokenId]
              return next
            })
            break
          case 'presence':
            setOnline(msg.online)
            break
          case 'hero':
            qc.invalidateQueries({ queryKey: ['characters', msg.characterId] })
            qc.invalidateQueries({ queryKey: ['game'] })
            break
        }
      }
      sock.onclose = () => {
        // Só limpa a referência se ela ainda for DESTE socket: no StrictMode
        // (dev) o efeito monta, desmonta e monta de novo, e o onclose do
        // primeiro socket chega depois do segundo já estar em ws.current.
        if (ws.current === sock) ws.current = null
        if (stopped) return
        setStatus('offline')
        // pode ter sido o servidor: a pessoa saiu da campanha ou mudou de papel
        qc.invalidateQueries({ queryKey: ['campaigns'] })
        timer = window.setTimeout(connect, backoff(attempt++))
      }
    }

    connect()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      ws.current?.close()
    }
  }, [qc, screen, campaign])

  // Câmera ao vivo (só o mestre; o servidor ignora os outros).
  // Limita a ~20 mensagens/s: o arraste do mouse dispara muito mais que isso,
  // e a última posição sempre é enviada (o "trailing" do throttle).
  const pending = useRef<{ mapId: string; view: MapView } | null>(null)
  const throttle = useRef<number | undefined>(undefined)
  const sendView = useCallback((mapId: string, view: MapView) => {
    pending.current = { mapId, view }
    if (throttle.current !== undefined) return
    const flush = () => {
      const p = pending.current
      pending.current = null
      if (!p) {
        throttle.current = undefined
        return
      }
      if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify({ type: 'view', ...p }))
      throttle.current = window.setTimeout(flush, 50)
    }
    flush()
  }, [])

  // Arraste ao vivo de um token (o TokenLayer só chama quando muda de
  // quadrado, então não precisa de throttle). null = soltou.
  const sendDrag = useCallback((tokenId: string, to: Cell | null) => {
    if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify({ type: 'drag', tokenId, to }))
  }, [])

  return { status, online, ghosts, sendView, sendDrag }
}
