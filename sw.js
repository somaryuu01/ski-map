/* Tiene Ski Map nel telefono. Il programma (piccolo) si salva tutto insieme a ogni versione e parte subito dalla copia:
   con poca rete non resta mai in attesa. La mappa (grande) si scarica una volta. Lo stato impianti prova prima la rete. */
const V = 'ski-b94763bbd4', DATA = 'giro-sci', BIG = /\/(snow|normal|terrain|around|land)[^/]*$/;
const CORE = ['app.js','app.webmanifest','controls.js','engine.js','fonts/b400.woff2','fonts/b500.woff2','fonts/b600.woff2','fonts/b700.woff2','fonts/bc600.woff2','fonts/bc700.woff2','icon-180.png','icon-192.png','icon.png','ids.json','index.html','live.js','network.json','now.js','now.json','parks.json','three.min.js','world.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('ski-') && k !== V) await caches.delete(k); const d = await caches.open(DATA); for (const r of await d.keys()) if (!BIG.test(new URL(r.url).pathname)) await d.delete(r); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'vai') self.skipWaiting(); });
self.addEventListener('fetch', e => { const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => { const big = BIG.test(u.pathname), c = await caches.open(big ? DATA : V), old = await c.match(q.mode === 'navigate' ? 'index.html' : q, { ignoreSearch: true });
    if (/\/now\.json$/.test(u.pathname)) { const net = fetch(q).then(r => { if (r.ok) c.put(q, r.clone()); return r; }); if (!old) return net; return Promise.race([net.catch(() => old), new Promise(f => setTimeout(f, 4000, old))]); }
    if (old) return old; const r = await fetch(q); if (r.ok && big) c.put(q, r.clone()); return r; })()); });
