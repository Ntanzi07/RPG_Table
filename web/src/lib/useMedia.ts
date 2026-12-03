import { useSyncExternalStore } from 'react'

// true enquanto a media query vale (ex.: celular). Acompanha a mudança de tamanho.
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
  )
}

export const PHONE = '(max-width: 767px)'
