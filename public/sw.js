// مستوى — service worker.
// The network stays the source of truth: pages are network-first and only fall back to the
// cached copy when the phone has no connection. Hashed build assets are cache-first because
// their name changes whenever their content does.
const VERSION = 'v2';
const PAGES = `mostawa-pages-${VERSION}`;
const ASSETS = `mostawa-assets-${VERSION}`;
const OFFLINE = '/offline.html';

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(PAGES).then((c) => c.addAll([OFFLINE])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== ASSETS).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

const isAsset = (url) => url.pathname.startsWith('/_next/static') || url.pathname.startsWith('/icons') || /\.(png|svg|woff2?|ico)$/.test(url.pathname);

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/api/')) return; // never serve a cached API answer

    if (isAsset(url)) {
        event.respondWith(
            caches.match(req).then((hit) => hit || fetch(req).then((response) => {
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(ASSETS).then((cache) => cache.put(req, copy)).catch(() => {});
                }
                return response;
            }).catch(() => new Response('', { status: 503 })))
        );
        return;
    }

    const wantsPage = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
    if (!wantsPage) return;

    event.respondWith(
        fetch(req).then((response) => {
            if (response.ok) {
                const copy = response.clone();
                caches.open(PAGES).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return response;
        }).catch(async () => {
            const hit = await caches.match(req);
            if (hit) return hit;
            const offline = await caches.match(OFFLINE);
            return offline || new Response('', { status: 503 });
        })
    );
});
