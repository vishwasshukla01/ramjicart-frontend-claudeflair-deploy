const CACHE_NAME = 'ramjicart-pages-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith('ramjicart-pages-') && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate'
      || /^\/(api|admin)(\/|$)/.test(new URL(request.url).pathname)) {
    return;
  }

  event.respondWith(
    fetch(request).then((response) => {
      if (response.ok && response.type === 'basic') {
        const responseToCache = response.clone();
        event.waitUntil(
          caches.open(CACHE_NAME).then((cache) => cache.put(request, responseToCache)).catch((error) => {
            console.error('Unable to cache page for offline use:', error);
          })
        );
      }
      return response;
    }).catch(() =>
      caches.match(request).then((cachedResponse) =>
        cachedResponse || caches.match('/').then((cachedHomePage) => cachedHomePage || Response.error())
      )
    )
  );
});

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (payload?.data?.ramjicart !== 'inbox') return;
  event.waitUntil(Promise.all([
    self.registration.showNotification('Ramjicart', {
      body: 'Open Ramjicart to view your latest updates.',
      tag: 'ramjicart-' + payload.data.notice,
      icon: '/images/ramjicart-192.png',
      data: {ramjicart: 'inbox'}
    }),
    self.clients.matchAll({type:'window'}).then(tabs => {
      for (const tab of tabs) tab.postMessage({ramjicart:'inbox'});
    })
  ]));
});
self.addEventListener('notificationclick', event => {
  if (event.notification.data?.ramjicart !== 'inbox') return;
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/index.html#notifications'));
});
