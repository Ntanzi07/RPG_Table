import { useSyncExternalStore } from 'react'

// PWA (ADR 0022): registro do service worker + o botão "Instalar app".

// O navegador só deixa registrar service worker em contexto seguro
// (https ou localhost). Em http://192.168.x.x, `navigator.serviceWorker`
// nem existe — e está tudo bem, o app funciona sem ele.
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('service worker:', e))
  })
}

// O Chrome (Android/desktop) avisa quando o app pode ser instalado com o
// evento "beforeinstallprompt". Guardamos o evento para disparar a janela
// de instalação quando a pessoa clicar no NOSSO botão.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as InstallEvent
  notify()
})
window.addEventListener('appinstalled', () => {
  deferred = null
  notify()
})

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useInstall() {
  const canPrompt = useSyncExternalStore(subscribe, () => deferred !== null)
  const standalone = window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return {
    canPrompt,
    standalone, // já está aberto como app
    ios,
    secure: window.isSecureContext,
    prompt: async () => {
      if (!deferred) return
      await deferred.prompt()
      deferred = null
      notify()
    },
  }
}
