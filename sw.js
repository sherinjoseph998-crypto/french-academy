// Offline: the app and the recordings are kept on this device. AI and sync still need the internet.
const CACHE = 'academy-1';
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './icon.svg', './manifest.webmanifest'])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (Array.isArray(e.data)) e.waitUntil(caches.open(CACHE).then(async c => { for (const u of e.data) { try { if (await c.match(u)) continue; if (u.startsWith('http')) await c.put(u, await fetch(u, { mode: 'no-cors' })); else await c.add(u); } catch { /* tried again next time */ } } })); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.hostname === 'cdn.stocksnap.io') { e.respondWith(caches.match(u.href).then(async hit => hit ?? fetch(u.href, { mode: 'no-cors' }))); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin || /\/api\//.test(u.pathname)) return;
  const keep = async r => { if (r.ok && r.status === 200 && r.type === 'basic') { const c = await caches.open(CACHE); await c.put(u.pathname, r.clone()); } return r; };
  if (/\/(audio|assets)\//.test(u.pathname)) {
    // Browsers ask for audio in parts; from the cache we answer with the part they want.
    e.respondWith((async () => {
      const hit = await caches.match(u.pathname) ?? await keep(await fetch(u.pathname));
      const range = /bytes=(\d+)-(\d*)/.exec(e.request.headers.get('range') ?? '');
      if (!range || !hit.ok) return hit;
      const b = await hit.arrayBuffer(), from = +range[1], to = range[2] ? Math.min(+range[2], b.byteLength - 1) : b.byteLength - 1;
      return new Response(b.slice(from, to + 1), { status: 206, headers: { 'content-type': hit.headers.get('content-type') ?? 'audio/mpeg', 'content-range': `bytes ${from}-${to}/${b.byteLength}`, 'accept-ranges': 'bytes' } });
    })());
  // The page itself is always asked for again, so a new version appears at once.
  } else e.respondWith(fetch(e.request.mode === 'navigate' ? u.href : e.request, { cache: 'no-cache' }).then(keep).catch(async () => await caches.match(u.pathname) ?? await caches.match(new URL('./', self.location).pathname)));
});
