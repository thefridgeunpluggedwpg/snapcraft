/* PhotoPixel service worker — caches the app so it works offline after first load.
 *
 * Update model (fixed 2026-12-01 after the owner kept seeing the old version):
 * the old worker was cache-first for EVERYTHING, including navigations, so the
 * first launch after a deploy served the stale shell while the new worker
 * installed in the background — and the running page never reloaded itself.
 * Now navigations are network-first (fresh shell on every reopen when online,
 * cached shell when offline), and the app shows a "New version available"
 * banner the moment a new worker installs (see main.js setupUpdates).
 */
const CACHE = 'photopixel-v7';
const SHELL = ['./', './index.html', './manifest.webmanifest', './sw.js'];
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './sw.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-192-maskable.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/icon.svg'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    /* Cache the shell first. The old code used one atomic addAll for every
       asset: a single failed fetch (e.g. a transient icon) failed the whole
       install and the new worker never activated. Icons are best-effort now;
       skipWaiting always runs. */
    try { await cache.addAll(SHELL); }
    catch (e) { await Promise.all(SHELL.map(u => cache.add(u).catch(() => {}))); }
    await Promise.all(ASSETS.filter(u => !SHELL.includes(u)).map(u => cache.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);

    if (event.request.mode === 'navigate') {
      /* Network-first for the app shell: a fresh launch gets the newest
         version whenever the phone is online. On a slow network, fall back
         to the cached shell after 4s rather than hanging the launch; the
         background fetch still refreshes the cache for next time. */
      const timeout = new Promise(res => setTimeout(() => res(null), 4000));
      const net = fetch(event.request).then(res => {
        if (res && res.ok) cache.put(event.request, res.clone());
        return res;
      }).catch(() => null);
      const res = await Promise.race([net, timeout]);
      if (res) { event.waitUntil(net); return res; }
      const cached = await cache.match(event.request, { ignoreSearch: true });
      if (cached) { event.waitUntil(net); return cached; }
      return (await cache.match('./index.html')) || (await cache.match('./'));
    }

    const cached = await cache.match(event.request, { ignoreSearch: true });
    const network = fetch(event.request).then(res => {
      if (res && res.ok) cache.put(event.request, res.clone());
      return res;
    }).catch(() => null);

    if (cached) {
      event.waitUntil(network);
      return cached;
    }
    const res = await network;
    if (res) return res;
    throw new Error('PhotoPixel is offline and this file is not cached.');
  })());
});
