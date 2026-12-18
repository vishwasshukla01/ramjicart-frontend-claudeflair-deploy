if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const pushScope = new URL('/push/', window.location.origin).href;
    navigator.serviceWorker.getRegistrations()
      .then((registrations) => {
        const pushRegistrations = registrations.filter((registration) => {
          if (registration.scope !== pushScope) return false;
          return [registration.active, registration.waiting, registration.installing]
            .some((worker) => {
              if (!worker) return false;
              const scriptUrl = new URL(worker.scriptURL);
              return scriptUrl.origin === window.location.origin
                && scriptUrl.pathname === '/firebase-messaging-sw.js';
            });
        });
        return Promise.all(pushRegistrations.map((registration) => registration.unregister()));
      })
      .then((results) => {
        if (results.some((unregistered) => !unregistered)) {
          console.error('A legacy push service worker could not be unregistered.');
        }
      })
      .catch((error) => {
        console.error('Legacy push service worker cleanup failed:', error);
      });

    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.error('Service worker registration failed:', error);
    });
  });
}
