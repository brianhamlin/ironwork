const PREFIX = `ironwork:${self.registration.scope}:`;
const CACHE = `${PREFIX}v1`;
const asset = path => new URL(path, self.registration.scope).href;
const SHELL = asset('./index.html');
const ASSETS = new Set([
  './index.html', './style.css', './app.js', './ironwork.js', './manifest.webmanifest',
  './icons/ironwork.svg', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
].map(asset));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll([...ASSETS].map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const canonical = `${url.origin}${url.pathname}`;
  const entry = request.mode === 'navigate' && (canonical === asset('./') || canonical === SHELL);
  if (!entry && !ASSETS.has(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(entry ? SHELL : request.url) || fetch(request);
  })());
});
