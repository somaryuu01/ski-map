/* Tiene l'app nel telefono: in montagna si apre anche senza rete. Prima la rete, poi la copia salvata. */
const N = 'giro-sci', BIG = /\.(jpg|png)$|terrain|around|land/;
const CORE = ['./', 'index.html', 'app.js', 'engine.js', 'now.js', 'now.json', 'ids.json', 'world.js', 'live.js', 'controls.js', 'three.min.js', 'network.json', 'parks.json', 'app.webmanifest'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(N).then(c => c.addAll(CORE))); }); self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET') return; const font = /fonts\.g/.test(e.request.url); if (!font && new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => { const c = await caches.open(N), old = await c.match(e.request, { ignoreSearch: true }); if (old && (font || BIG.test(e.request.url))) return old;
    try { const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; } catch (x) { if (old) return old; throw x; } })()); });
