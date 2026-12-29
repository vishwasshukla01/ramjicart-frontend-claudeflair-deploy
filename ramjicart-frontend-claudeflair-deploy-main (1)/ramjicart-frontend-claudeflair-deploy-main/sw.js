// Keep account, checkout and order pages out of Cache Storage.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(
    names.filter(name => name.startsWith('ramjicart-pages-')).map(name => caches.delete(name))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/(api|admin)(\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offline | Ramjicart</title>
<style>body{margin:0;background:#0b1f3a;color:white;font:16px system-ui;display:grid;place-items:center;min-height:100vh;text-align:center}main{padding:24px}b{color:#ff964c;font-size:24px}p{color:#d1e5fb}a{display:inline-block;background:#ff964c;color:#0b1f3a;font-weight:bold;padding:14px 24px;border-radius:14px;text-decoration:none;margin-top:12px}</style>
<main><b>Ramjicart</b><h1>You're offline</h1><p>Check your connection to see the latest prices and orders.</p><a href="/">Retry home</a></main></html>`,
    { status:503, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'} }
  )));
});

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (payload?.data?.ramjicart !== 'inbox') return;
  event.waitUntil(Promise.all([
    self.registration.showNotification(payload.data.offerTitle || 'Ramjicart', {
      image: payload.data.image || undefined,
      body: payload.data.statusText || 'Open Ramjicart to view your latest updates.',
      tag: 'ramjicart-' + payload.data.notice,
      icon: '/images/ramjicart-app-192.png',
      data: {ramjicart: 'inbox', offer: payload.data.offerTitle ? payload.data.notice : null}
    }),
    self.clients.matchAll({type:'window'}).then(tabs => {
      for (const tab of tabs) tab.postMessage({ramjicart:'inbox'});
    })
  ]));
});
self.addEventListener('notificationclick', event => {
  if (event.notification.data?.ramjicart !== 'inbox') return;
  event.notification.close();
  event.waitUntil((async () => {
    const offer = event.notification.data.offer;
    if (/^[0-9]+$/.test(offer)) {
      await self.clients.openWindow('/#offer-' + offer);
      return;
    }
    const tabs = await self.clients.matchAll({type:'window'});
    const home = tabs.find(tab => ['/', '/index.html'].includes(new URL(tab.url).pathname));
    if (home) {
      try {
        await home.focus();
        home.postMessage({ramjicart:'inbox', open:true});
        return;
      } catch { /* The tab may have closed. */ }
    }
    await self.clients.openWindow('/#notifications');
  })());
});
