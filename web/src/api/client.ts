// Cliente HTTP da API. Um lugar só para: cookie, JSON, e erros no formato
// {"error": "mensagem"} que o backend sempre usa.

import { campaignId } from '../lib/campaign'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData
  const headers: Record<string, string> = {}
  if (body && !isForm) headers['Content-Type'] = 'application/json'
  const campaign = campaignId() // a campanha em que esta aba está (ADR 0039)
  if (campaign) headers['X-Campaign'] = campaign
  const res = await fetch(path, {
    method,
    credentials: 'same-origin', // manda o cookie de sessão (mesma origem: Vite/nginx)
    headers,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const type = res.headers.get('Content-Type') ?? ''
  const data = type.includes('application/json') ? await res.json() : await res.text()
  if (!res.ok) {
    const msg = typeof data === 'object' && data && 'error' in data ? String(data.error) : `erro ${res.status}`
    throw new ApiError(res.status, msg)
  }
  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'algo deu errado'
}
