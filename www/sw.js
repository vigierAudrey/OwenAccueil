// Service worker de la page d'accueil : la rend disponible hors-ligne.
// Il ne s'occupe QUE des fichiers de l'accueil : chaque appli (/FrancaisOwen/…) a son propre
// service worker, et l'accueil ne doit jamais servir une vieille copie de leurs fichiers.
// ⚠️ À chaque modification de l'accueil : incrémenter VERSION.

const VERSION = 'v1';
const CACHE = `owenaccueil-${VERSION}`;
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'js/app.js', 'js/dom.js', 'icons/icon-192.png', 'icons/icon-512.png'];
const OWN = new Set(ASSETS.map((a) => new URL(a, self.registration.scope).href));

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('owenaccueil-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Réseau d'abord (l'accueil est minuscule), cache si hors-ligne.
self.addEventListener('fetch', (e) => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !OWN.has(url)) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone()));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./')))
  );
});
