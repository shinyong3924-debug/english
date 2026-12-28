// 온라인이면 최신 파일을 받고, 오프라인이거나 4초 넘게 걸리면 저장된 파일을 씁니다.
const CACHE = 'one-sentence';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'sentences.txt', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const net = fetch(e.request.url, { cache: 'no-cache' }).then(async r => {
    if (r.ok) await (await caches.open(CACHE)).put(e.request.url, r.clone());
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  const saved = async () => {
    const hit = await (await caches.open(CACHE)).match(e.request.url, { ignoreSearch: true });
    if (!hit) return net;
    const headers = new Headers(hit.headers); headers.set('x-offline', '1');
    return new Response(hit.body, { status: hit.status, headers });
  };
  const slow = new Promise(res => setTimeout(res, 4000)).then(saved);
  e.respondWith(Promise.race([net.catch(saved), slow]));
});
