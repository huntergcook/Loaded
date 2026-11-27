/* Loaded: offline play.
   The page is always fetched from the network first (revalidated, never the HTTP cache), so a new build shows up
   the moment it is published; the cached copy is only used when the network is down or too slow to answer.
   Icons and the manifest are served from the cache and refreshed in the background.
   Bump VERSION to throw every cached file away (only needed if an icon changes and must update at once). */
const VERSION = 'v1';
const CACHE = 'loaded-' + VERSION;
const SCOPE = self.registration.scope;                 // https://<host>/Loaded/
const PAGE = SCOPE;                                    // the game is one HTML file, cached under the scope URL
const ASSETS = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon.png'];
const SLOW = 4000;                                     // a network that has not answered by now loses to the cached page

const put = (key, res) => caches.open(CACHE).then(c => c.put(key, res)).catch(() => {});
const good = res => res && res.ok && res.type === 'basic';

self.addEventListener('install', e => {
  // each file on its own: one missing icon must not stop the game from being cached
  e.waitUntil(caches.open(CACHE).then(c => Promise.all([PAGE].concat(ASSETS.map(a => SCOPE + a)).map(u =>
    fetch(u, { cache: 'no-cache' }).then(r => (good(r) ? c.put(u, r) : null)).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('loaded-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function page(req) {
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => { if (good(res)) put(PAGE, res.clone()); return res; });
  const cached = () => caches.open(CACHE).then(c => c.match(PAGE));
  const slow = new Promise(r => setTimeout(r, SLOW)).then(cached).then(hit => hit || net);
  // online and quick: the fresh page. Offline, an error page, or slow: the cached page (while the fetch still refreshes the cache).
  return Promise.race([net.then(res => (good(res) ? res : cached().then(hit => hit || res))), slow]).catch(() => cached().then(hit => hit || Response.error()));
}

function asset(req) {
  return caches.open(CACHE).then(c => c.match(req.url).then(hit => {
    const net = fetch(req).then(res => { if (good(res)) c.put(req.url, res.clone()); return res; });
    if (hit) { net.catch(() => {}); return hit; }
    return net;
  }));
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin || !url.href.startsWith(SCOPE)) return;
  const path = url.href.slice(SCOPE.length).split(/[?#]/)[0];
  if (req.mode === 'navigate') { if (path === '' || path === 'index.html') e.respondWith(page(req)); return; }
  if (ASSETS.includes(path)) e.respondWith(asset(req));
});
