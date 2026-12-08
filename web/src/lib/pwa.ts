// PWA (ADR 0022): registro do service worker.

// O navegador só deixa registrar service worker em contexto seguro
// (https ou localhost). Em http://192.168.x.x, `navigator.serviceWorker`
// nem existe — e está tudo bem, o app funciona sem ele.
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('service worker:', e))
  })
}
