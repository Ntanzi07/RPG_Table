import { useHealth } from '../api/hooks'

// Que endereço vai no QR code (ADR 0022), em ordem de preferência:
//   1. PUBLIC_URL do .env (o mestre configurou → é a verdade)
//   2. o endereço pelo qual ESTA tela foi aberta, se não for localhost
//   3. os IPs de rede que o servidor enxerga (modo dev, sem Docker)
// "localhost" no celular do usuário é o próprio celular — nunca serve.

const isLocal = (host: string) => /^(localhost|127\.|\[?::1\]?$|0\.0\.0\.0)/.test(host)

export type Invite = {
  url: string | null
  others: string[]
  problem: null | 'docker' | 'none'
}

export function useInvite(): Invite {
  const { data } = useHealth()
  const candidates: string[] = []

  if (data?.publicUrl) {
    try {
      if (!isLocal(new URL(data.publicUrl).hostname)) candidates.push(data.publicUrl.replace(/\/$/, ''))
    } catch { /* PUBLIC_URL inválida: ignora */ }
  }
  if (!isLocal(location.hostname)) candidates.push(location.origin)
  const port = location.port ? `:${location.port}` : ''
  for (const ip of data?.lanIps ?? []) candidates.push(`${location.protocol}//${ip}${port}`)

  const unique = [...new Set(candidates)]
  return {
    url: unique[0] ?? null,
    others: unique.slice(1),
    problem: unique.length ? null : data?.inContainer ? 'docker' : data ? 'none' : null,
  }
}
