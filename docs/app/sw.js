/* Negosyo360 offline engine — generated at build time. No paid services. */
const VERSION = 'n360-mx4tvf7c'
const PRECACHE = ["./","./assets/index-C1b2Sy4c.js","./assets/browser-Di9vXCiL.js","./assets/browser-xkvo-hqm.js","./assets/html2canvas-YyspwJXN.js","./assets/index.es-C6l-iOxN.js","./assets/jspdf.es.min-Cs3cDds_.js","./assets/jspdf.plugin.autotable-CZfN-A3H.js","./assets/purify.es-BQJV6A36.js","./assets/index-CEbycIFh.css","./assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2","./assets/inter-latin-wght-normal-Dx4kXJAl.woff2","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png","./icons/apple-touch-icon.png","./donate/gcash-20.jpg","./donate/gcash-50.jpg","./donate/gcash-100.jpg"]

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(PRECACHE)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('n360-') && k !== VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  if (req.mode === 'navigate') {
    // App pages: try network for freshness, fall back to cached app shell offline.
    event.respondWith(
      fetch(req).catch(() => caches.match('./', { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
    )
    return
  }
  // Built files are content-hashed: serve from cache first.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) =>
      cached || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)) }
        return res
      })
    )
  )
})
