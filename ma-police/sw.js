/* Ma Police — fonctionne hors ligne : tous les fichiers de l'appli sont gardés en cache. */
const VERSION = 'ma-police-v1';
const FICHIERS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/ttf.js', 'js/trace.js', 'js/vision.js', 'js/fontbuilder.js', 'js/store.js', 'js/app.js',
  'assets/studio/se-mot.png', 'assets/studio/se-point.png',
  'assets/fonts/fredoka-latin-700-normal.woff2', 'assets/fonts/nunito-latin-700-normal.woff2',
  'assets/fonts/nunito-latin-800-normal.woff2', 'assets/fonts/caveat-latin-700-normal.woff2',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match('index.html'))));
});
