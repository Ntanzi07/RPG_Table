// Service worker do RPG Table (ADR 0022). Escrito à mão, de propósito pequeno.
//
// Só funciona em contexto seguro (https:// ou localhost). Pela rede de casa
// em http://192.168.x.x o navegador simplesmente não registra — e o app
// funciona normal, sem ele.
//
// Estratégias:
//   /assets/*  → cache primeiro: o nome tem hash, o conteúdo nunca muda
//   páginas    → rede primeiro: depois de atualizar o app ninguém fica preso
//                na versão velha; sem rede, usa a última cópia
//   /api, /uploads, WebSocket → nunca passam pelo cache (dados ao vivo)

const CACHE = 'rpgtable-v1'
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)))
  self.skipWaiting() // versão nova assume sem esperar fechar todas as abas
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) return

  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
        return res
      })),
    )
    return
  }

  if (req.mode === 'navigate') {
    // Toda rota do app é o mesmo index.html (React Router decide a tela).
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)) }
          return res
        })
        .catch(() => caches.match('/')),
    )
  }
})
