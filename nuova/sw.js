/* Tiene Ski Map nel telefono. Il programma (piccolo) si salva tutto insieme a ogni versione e parte subito dalla copia:
   con poca rete non resta mai in attesa. La mappa (grande) si scarica una volta. Lo stato impianti prova prima la rete. */
const V = 'nuova-055a90404f', DATA = 'giro-sci', BIG = /\/(snow|normal|terrain|around|land)[^/]*$/;
const CORE = ['app.js','app.webmanifest','coach.js','controls.js','engine.js','icon-180.png','icon-192.png','icon.png','ids.json','img/ciampi.jpg','img/dante.jpg','img/pana.jpg','img/seceda.jpg','img/sella.jpg','img/siusi.jpg','index.html','lingue/cs.json','lingue/de.json','lingue/en.json','lingue/es.json','lingue/fr.json','lingue/ja.json','lingue/nl.json','lingue/pl.json','lingue/pt.json','lingue/ro.json','lingue/ru.json','lingue/sv.json','lingue/zh.json','lingue.js','live.js','network.json','now.js','now.json','parks.json','three.min.js','world.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('nuova-') && k !== V) await caches.delete(k); const d = await caches.open(DATA); for (const r of await d.keys()) if (!BIG.test(new URL(r.url).pathname)) await d.delete(r); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'vai') self.skipWaiting(); });
self.addEventListener('fetch', e => { const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => { const big = BIG.test(u.pathname), c = await caches.open(big ? DATA : V), old = await c.match(q.mode === 'navigate' ? 'index.html' : q, { ignoreSearch: true });
    if (/\/now\.json$/.test(u.pathname)) { const net = fetch(q).then(r => { if (r.ok) c.put(q, r.clone()); return r; }); if (!old) return net; return Promise.race([net.catch(() => old), new Promise(f => setTimeout(f, 4000, old))]); }
    if (old) return old; const r = await fetch(q); if (r.ok && big) c.put(q, r.clone()); return r; })()); });
