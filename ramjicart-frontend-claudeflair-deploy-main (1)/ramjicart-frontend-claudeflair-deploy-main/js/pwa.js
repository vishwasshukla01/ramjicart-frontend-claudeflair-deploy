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

(() => {
  const banner = document.getElementById('rc-install');
  if (!banner || !window.isSecureContext) return;
  const button = document.getElementById('rc-get');
  const guide = document.getElementById('rc-guide');
  const standalone = matchMedia('(display-mode: standalone)');
  let installed = false;
  let promptEvent = null;
  function update() {
    banner.hidden = installed || standalone.matches || !!navigator.standalone;
    if (banner.hidden && guide.open) guide.close();
  }
  update();
  standalone.addEventListener?.('change', update);
  window.addEventListener('appinstalled', () => {
    installed = true;
    promptEvent = null;
    update();
  });
  const key = 'rc-install-minimized-until';
  try {
    if (Number(localStorage.getItem(key)) > Date.now()) banner.classList.add('compact');
  } catch {}
  document.getElementById('rc-hide').onclick = () => {
    banner.classList.add('compact');
    button.focus({preventScroll:true});
    try { localStorage.setItem(key, String(Date.now() + 7 * 86400000)); } catch {}
  };
  window.addEventListener('beforeinstallprompt', event => {
    if (banner.hidden) return;
    event.preventDefault();
    promptEvent = event;
  });
  function showGuide() {
    const ua = navigator.userAgent;
    const apple = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1);
    let steps = 'Open this site in Chrome or Edge. Look for the install icon in the address bar or the install option in the browser menu.';
    if (apple) steps = 'Open ramjicart.in in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.';
    else if (/Android/.test(ua)) steps = 'Open ramjicart.in in Chrome. Tap the three dots, choose Add to Home screen, then Install or Create shortcut.';
    else if (/Mac/.test(ua) && /Version\/.*Safari/.test(ua)) steps = 'In Safari, choose File, then Add to Dock if available. Confirm with Add.';
    if (!guide.showModal) return window.alert(steps);
    guide.querySelector('p').textContent = steps;
    guide.showModal();
  }
  button.onclick = async () => {
    if (!promptEvent) return showGuide();
    const current = promptEvent;
    promptEvent = null;
    button.disabled = true;
    try {
      await current.prompt();
      if ((await current.userChoice).outcome === 'accepted') banner.hidden = true;
    } catch { if (!banner.hidden) showGuide(); }
    finally { button.disabled = false; }
  };
})();
