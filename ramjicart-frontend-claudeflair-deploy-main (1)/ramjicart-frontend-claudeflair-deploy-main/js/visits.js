// First-party counts only. No location, page URL, user ID or account cookies.
(() => {
    if (!["ramjicart.in", "www.ramjicart.in"].includes(location.hostname) ||
        navigator.globalPrivacyControl || navigator.doNotTrack === "1" || !crypto.randomUUID) return;
    const send = window.fetch.bind(window);
    let last = 0, day, timer;
    function tick() {
        clearTimeout(timer);
        if (document.hidden) return;
        const now = Date.now();
        const today = Math.floor((now + 19800000) / 86400000); // IST
        if (today !== day || now - last >= 120000) {
            try {
                const key = "ramjicart:daily-visitor";
                const [stored, value] = (localStorage.getItem(key) || "").split("/");
                const id = stored === String(today) && value?.length === 36 ? value : crypto.randomUUID();
                if (id !== value) localStorage.setItem(key, today + "/" + id);
                const body = (day === today ? "h:" : "v:") + id;
                day = today;
                last = now;
                send("https://api.ramjicart.in/api/traffic", {
                    method:"POST", credentials:"omit", referrerPolicy:"no-referrer",
                    headers:{"Content-Type":"text/plain"}, body, keepalive:true
                }).catch(() => {});
            } catch { return; } // Storage unavailable
        }
        timer = setTimeout(tick, Math.max(1000, last + 120000 - now));
    }
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    window.addEventListener("pagehide", () => clearTimeout(timer));
    tick();
})();
