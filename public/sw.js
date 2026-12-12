// مستوى — service worker. Deliberately conservative: the network stays the
// source of truth, and the only thing cached is the offline page.
const CACHE = 'mostawa-offline-v1';
const OFFLINE = '/offline.html';

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
    event.respondWith(
        fetch(req).catch(() =>
            req.mode === 'navigate'
                ? caches.match(OFFLINE).then((r) => r || new Response('', { status: 503 }))
                : new Response('', { status: 503 })
        )
    );
});
