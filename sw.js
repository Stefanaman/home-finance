// Keeps the app's own files on the device so it opens quickly and offline.
// Data always comes from Google Sheets; nothing from Google is cached here.
const CACHE = 'hf-v1.2.0';
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/calc.js', 'js/logos.js', 'js/store.js', 'js/config.js', 'js/sample.js', 'js/lock.js', 'js/update.js',
  'js/docs.js', 'js/docs-data.js', 'js/drive.js', 'js/drive-demo.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first, and always asking GitHub whether the file changed ('no-cache'): its pages may otherwise be
// reused for 10 minutes. The cache here is only the offline fallback.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
