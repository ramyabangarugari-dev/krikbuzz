const key = 'krikbuzz-ui-v12'
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(key)
      .then((c) =>
        c.addAll([
          '/',
          '/app.js',
          '/prob-worker.js',
          '/demo-model.js',
          '/probability.js',
          '/match.js',
          '/fixtures.js',
          '/engine.js',
          '/style.css',
          '/ground.webp',
          '/brand.webp',
          '/icon.svg',
          '/app.webmanifest',
        ]),
      ),
  ),
)
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (
    e.request.method !== 'GET' ||
    u.origin !== location.origin ||
    u.pathname.startsWith('/api/')
  )
    return
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request.mode==='navigate'?'/':e.request)))
})
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('krikbuzz-ui-') && name !== key)
            .map((name) => caches.delete(name)),
        ),
      ),
  ),
)
self.addEventListener('push', (event) => {
  if (!event.data) return
  const data = event.data.json()
  event.waitUntil(
    self.registration.showNotification('Krikbuzz Live · '+(data.title||'Wicket'), {
      body: data.text,
      tag: 'ball-' + data.match+'-'+data.seq,
      icon: '/icon.svg',
    }),
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    clients
      .matchAll({ type: 'window' })
      .then((windows) =>
        windows.length ? windows[0].focus() : clients.openWindow('/'),
      ),
  )
})
