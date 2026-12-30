importScripts('db.js');
const CACHE = 'lart-v1', FICHEIROS = ['./', 'index.html', 'app.js', 'db.js', 'estilo.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'badge.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHEIROS))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await clients.claim();
})()));
// Rede primeiro, para as atualizações chegarem logo; sem rede, abre o que está guardado.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(x => x.put(e.request, c))); }
    return r;
  }).catch(async () => await caches.match(e.request, { ignoreSearch: true }) || caches.match('index.html')));
});
self.addEventListener('push', e => e.waitUntil((async () => {
  let m = {};
  try { m = e.data.json(); } catch { /* mostra na mesma uma notificação: o iPhone exige-o */ }
  try {
    await juntarAvisos((m.i || []).map((a, n) => ({ id: a.id, s: a.s, k: a.k, t: a.t, u: a.u || '', d: m.d * 1000, n, lido: false })));
    await porCfg('ultimo', Date.now());
  } catch (x) { console.error(x); }
  await self.registration.showNotification(m.t || 'LART Avisos', { body: m.b || 'Tens avisos novos.', icon: 'icon-192.png', badge: 'badge.png', tag: 'lart-' + (m.d || Date.now()) + '-' + (m.p || 0) });
  const porLer = (await lerAvisos().catch(() => [])).filter(a => !a.lido).length;
  if (navigator.setAppBadge) await navigator.setAppBadge(porLer).catch(() => {});
  for (const c of await clients.matchAll({ type: 'window' })) c.postMessage('novos');
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const [c] = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    return c ? c.focus() : clients.openWindow('./');
  })());
});
