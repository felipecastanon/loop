/* Guarda la pantalla de la app, nunca tus datos, para que abra al instante y sin conexión. */
const V = 'a6494480df8f', ARCHIVOS = ['./', 'nube.js', 'app.js', 'app.webmanifest', 'icono.png', 'icono-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/atajos/')) return; // un atajo servido desde aquí, Safari lo enseña como texto en vez de abrirlo
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
