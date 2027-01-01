// Keeps the app working offline. Page and code come from the network first; big fixed files from the cache.
const NAME = 'score-writer-4', FIXED = /\/(piano\/\d+\.mp3|pages\/\d+\.webp|vexflow\.js|icon-\d+\.png)$/;
const FILES = ['./', 'music.js', 'app.js', 'vexflow.js', 'hymns.json', 'book.json', ...Array.from({length: 25}, (_, i) => `book/${i}.json`), 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...Array.from({length: 26}, (_, i) => `piano/${24 + i * 3}.mp3`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('score-writer-') && x !== NAME).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const net = () => fetch(e.request).then(r => { if (r.status === 200) { const c = r.clone(); e.waitUntil(caches.open(NAME).then(x => x.put(e.request, c))); } return r; });
  e.respondWith(caches.open(NAME).then(c => FIXED.test(u.pathname) ? c.match(e.request).then(r => r || net()) : net().catch(() => c.match(e.request, {ignoreSearch: true}))));
});
