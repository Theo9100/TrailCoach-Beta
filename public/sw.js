/* Service worker TrailCoach : l'app fonctionne hors connexion après la première visite. */
const CACHE = 'trailcoach-v2';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !isFont) return;
  if (url.origin === location.origin && url.pathname.startsWith('/api/')) return; // jamais de cache pour l'API

  // Pages : réseau d'abord (nouvelle version dès qu'elle existe), cache en secours hors connexion.
  // Seule la page d'accueil sert de coquille hors connexion (les pages Confidentialité et Conditions ne l'écrasent pas).
  if (req.mode === 'navigate') {
    const shell = url.pathname === '/' || url.pathname === '/index.html';
    e.respondWith(
      fetch(req)
        .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(shell ? '/' : req, copy)); } return res; })
        .catch(() => caches.match(shell ? '/' : req).then((r) => r || caches.match('/'))),
    );
    return;
  }

  // Fichiers statiques (JS, CSS, polices, icônes) : cache d'abord, mis à jour en arrière-plan.
  e.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
});
