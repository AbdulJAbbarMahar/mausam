// Lets the app install on a phone and open without signal. Fresh files first; the saved copy only when offline.
// Live data is cached separately by data.js.
const NAME = 'mausam-app';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'core.js', 'data.js', 'home.js', 'art.js', 'words.js', 'chart.js', 'search.js', 'map.js',
  'drivers.js', 'world.js', 'official.js', 'data.json', 'models.json', 'places/top.json', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(NAME).then(c => c.put(e.request, copy))); }
    return res;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
