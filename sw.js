// Friday Links: keeps the app working without signal
const CACHE = 'friday-links-v1';
const TILES = 'friday-links-tiles-v1';
const PAGES = ['index.html', 'watch.html'];
const SOUNDS = ['sounds/birdie.mp3', 'sounds/eagle.mp3', 'sounds/ace.mp3', 'sounds/par.mp3'];
const PHOTOS = ['splash', 'green', 'fairway', 'bunkers', 'sunset', 'board', 'course1', 'course2', 'course3', 'course4', 'course5', 'course6', 'course7', 'course8'].map(n => `photos/${n}.jpg`);
const LIBS = [
  'https://cdn.tailwindcss.com/3.4.17',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap'
];
const isLib = u => /^(cdn\.tailwindcss\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname);
const isTile = u => /(^|\.)arcgisonline\.com$/.test(u.hostname) || (u.hostname === 'api.mapbox.com' && u.pathname.includes('/tiles/'));

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(PAGES.concat('manifest.json', 'icon.png', SOUNDS, PHOTOS).map(async p => {
      try { const r = await fetch(p, { cache: 'no-cache' }); if (r.ok) await c.put(p, r); } catch (_) {}
    }));
    await Promise.all(LIBS.map(async u => { try { await c.put(u, await fetch(new Request(u, { mode: 'no-cors' }))); } catch (_) {} }));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('friday-links') && k !== CACHE && k !== TILES) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function page(req, name) {
  const c = await caches.open(CACHE);
  const net = fetch(req.url, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(name, r.clone()); return r; });
  net.catch(() => {});
  const saved = await c.match(name);
  if (!saved) return net;
  // Weak signal: after 4 seconds open the saved copy instead of waiting
  try {
    const r = await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))]);
    return r.ok ? r : saved;
  } catch (_) { return saved; }
}
async function cacheFirst(e, req, name, max) {
  const c = await caches.open(name);
  const hit = await c.match(req.url);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') {
    e.waitUntil(c.put(req.url, r.clone()).then(async () => {
      if (!max) return;
      const keys = await c.keys();
      for (const k of keys.slice(0, Math.max(0, keys.length - max))) await c.delete(k);
    }).catch(() => {}));
  }
  return r;
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    const base = new URL(self.registration.scope).pathname;
    if (!u.pathname.startsWith(base)) return;
    const f = u.pathname.slice(base.length) || 'index.html';
    if (PAGES.includes(f)) e.respondWith(page(req, f));
    else if (f === 'manifest.json' || f === 'icon.png' || SOUNDS.includes(f)) e.respondWith(page(req, f));
    else if (PHOTOS.includes(f)) e.respondWith(caches.open(CACHE).then(async c => (await c.match(f)) || page(req, f)));
    return;
  }
  if (isLib(u)) e.respondWith(cacheFirst(e, req, CACHE));
  else if (isTile(u)) e.respondWith(cacheFirst(e, req, TILES, 500));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
