(() => {
    const slot = document.querySelector('a[data-spotlight]');
    if (!slot || !window.IntersectionObserver || !window.RamjicartAPI) return;
    let enabled = !slot.hidden;
    const original = slot.cloneNode(true);
    original.hidden = false;
    const daily = document.createElement("a");
    daily.href = "/daily.html";
    daily.textContent = "Ramjicart Daily →";
    daily.hidden = true;
    slot.after(daily);
    let current = slot, watcher, timer, visible = false, ticket, version = 0;
    async function post(data) {
        const result = await fetch("/api/customer/ad", {method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify(data)});
        return result.ok ? result.json() : {};
    }
    function measure() {
        clearTimeout(timer);
        if (!visible || document.hidden || !ticket) return;
        timer = setTimeout(() => {
            if (!document.hidden && visible && ticket && current.isConnected) {
                post({ticket}).catch(() => {});
                ticket = null;
                watcher.disconnect();
            }
        }, 2100);
    }
    async function refresh() {
        const seq = ++version;
        watcher?.disconnect();
        clearTimeout(timer);
        ticket = null;
        visible = false;
        const fallback = original.cloneNode(true);
        current.replaceWith(fallback);
        current = fallback;
        daily.hidden = true;
        current.hidden = !enabled;
        if (!enabled || !RamjicartAPI.signedIn()) return;
        const loc = window.RamjicartLocation?.get();
        const lat = loc?.latitude ?? loc?.lat, lng = loc?.longitude ?? loc?.lng;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const {ad} = await post({lat,lng});
        if (!ad || seq !== version) return;
        const link = original.cloneNode(false);
        link.href = "restaurant.html?id=" + encodeURIComponent(ad.id);
        const copy = document.createElement("span");
        const tag = document.createElement("small");
        tag.textContent = ad.house ? "Ramjicart pick" : "Sponsored";
        const title = document.createElement("strong");
        title.textContent = ad.shop;
        copy.append(tag,document.createElement("br"),title,document.createElement("br"),ad.headline);
        if (/^(https:\/\/|\/(?!\/))/.test(ad.image)) {
            const logo = new Image(56,56);
            logo.alt = "";
            logo.src = ad.image;
            logo.style.cssText = "border-radius:12px;object-fit:cover;margin-right:12px";
            logo.onerror = () => logo.remove();
            link.append(logo);
        }
        copy.style.flex = "1";
        link.append(copy,"Menu →");
        current.replaceWith(link);
        current = link;
        daily.hidden = false;
        if (ad.house) return;
        ticket = ad.ticket;
        watcher = new IntersectionObserver(entries => {
            if (seq !== version) return;
            visible = entries[entries.length-1].intersectionRatio >= .5;
            measure();
        }, {threshold:[0,.5]});
        watcher.observe(link);
    }
    const load = () => refresh().catch(() => {});
    document.addEventListener("ramjicart:rewards-ads", e => {
        if (enabled === e.detail) return;
        enabled = e.detail;
        load();
    });
    document.addEventListener("visibilitychange", measure);
    document.addEventListener("ramjicart:location-saved", load);
    window.addEventListener("pageshow", e => { if (e.persisted) load(); });
    load();
})();