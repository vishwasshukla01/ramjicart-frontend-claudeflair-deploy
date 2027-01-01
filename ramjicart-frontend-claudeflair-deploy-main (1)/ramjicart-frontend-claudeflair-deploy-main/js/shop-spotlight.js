function spotlightLink(ad) {
    const link = document.createElement("a");
    const external = !!ad.website;
    if (external) {
        const url = new URL(ad.website);
        if (url.protocol !== "https:" || url.username || url.password) throw Error("Invalid destination");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer nofollow sponsored";
    } else {
        link.href = "/restaurant.html?id=" + encodeURIComponent(ad.id);
    }
    link.className = "rc-promo";
    const text = document.createElement("div");
    const badge = document.createElement("small");
    badge.textContent = ad.house ? "Ramjicart pick" : "Sponsored";
    const title = document.createElement("strong");
    title.textContent = ad.shop;
    const detail = document.createElement("div");
    detail.textContent = ad.headline;
    const action = document.createElement("b");
    action.textContent = external ? "Visit website ↗" : "View menu →";
    text.append(badge, title, detail, action);
    link.append(text);
    if (/^(https:\/\/|\/(?!\/))/.test(ad.image)) {
        const logo = new Image();
        logo.alt = "";
        logo.src = ad.image;
        logo.onerror = () => logo.remove();
        link.append(logo);
    }
    return link;
}

(() => {
    const slots = [...document.querySelectorAll("[data-spotlight]")];
    if (!slots.length) return;
    const page = slots[0].dataset.page;
    let enabled = page === "home", version = 0, orderId;
    const originals = slots.map(node => node.cloneNode(true));
    const daily = document.createElement("a");
    daily.href = "/daily.html";
    daily.textContent = "Ramjicart Daily →";
    daily.hidden = true;
    slots.find(node => node.getAttribute("href") === "/daily.html")?.after(daily);
    const monitors = new Set();
    // Carousel slides can be remounted with the same signed view ticket.
    const submitted = new Set();
    const pending = new Map();
    function post(data) {
        const key = JSON.stringify(data);
        if (pending.has(key)) return pending.get(key);
        if (data.ticket) {
            if (submitted.has(data.ticket)) return Promise.resolve({});
            submitted.add(data.ticket);
        }
        const task = send(data).finally(() => pending.delete(key));
        pending.set(key,task);
        return task;
    }
    async function send(data) {
        const result = await fetch("/api/customer/ad", {method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify(data)});
        return result.ok ? result.json() : {};
    }
    function watch(node, ticket, seq) {
        let timer, visible = false, stopped = false;
        function stop() {
            stopped = true;
            clearTimeout(timer);
            observer.disconnect();
            node.removeEventListener("adready",measure);
            monitors.delete(monitor);
        }
        function measure() {
            clearTimeout(timer);
            if ((node.classList.contains("campaign-card") && node.dataset.ready !== "true") || stopped || !visible || document.hidden || seq !== version) return;
            timer = setTimeout(() => {
                if (visible && !document.hidden && node.isConnected && seq === version)
                    post({ticket}).catch(() => {});
                stop();
            }, 1000);
        }
        const observer = new IntersectionObserver(entries => {
            visible = entries[entries.length-1].intersectionRatio >= .5;
            measure();
        }, {threshold:[0,.5]});
        const monitor = {stop,measure};
        monitors.add(monitor);
        node.addEventListener("adready",measure);
        observer.observe(node.querySelector(".campaign-stage") || node);
        return stop;
    }
    let holdTimer, heldOrder;
    function releaseScroll() {
        clearTimeout(holdTimer);
        document.documentElement.classList.remove("rc-order-hold");
    }
    function showOrderOffers() {
        const group = slots[0].closest(".order-offers");
        if (!group || document.hidden || !orderId || heldOrder === orderId ||
            group.querySelectorAll(".rc-premium").length < 2) return;
        heldOrder = orderId;
        group.scrollIntoView({block:"center", behavior:"instant"});
        document.documentElement.classList.add("rc-order-hold");
        holdTimer = setTimeout(releaseScroll, 2000);
    }
    // Local promotions never carry a paid view ticket.
    function showOwn(i) {
        let own;
        if (page === "order") {
            const [shop, headline, href, action] = i === 0
                ? ["Ramjicart Daily", "Explore weekly and monthly meal plans.", "/daily.html", "Explore plans"]
                : ["Ramjicart Rewards", "Check your rewards and available offers.", "/rewards.html", "View rewards"];
            own = spotlightLink({house:true, shop, headline});
            own.href = href;
            own.querySelector("b").textContent = action + " →";
            own.classList.add("rc-premium");
        } else {
            own = originals[i].cloneNode(true);
            own.hidden = false;
            if (own.getAttribute("href") === "/daily.html") daily.hidden = true;
        }
        slots[i].stop?.();
        slots[i].replaceWith(own);
        slots[i] = own;
    }
    function reset() {
        releaseScroll();
        version++;
        submitted.clear();
        if (page === "home") window.setHomeOffers?.([]);
        monitors.forEach(m => m.stop());
        daily.hidden = true;
        originals.forEach((original,i) => {
            const fallback = original.cloneNode(true);
            slots[i].stop?.();
            fallback.hidden = true;
            slots[i].replaceWith(fallback);
            slots[i] = fallback;
        });
    }
    async function refresh() {
        reset();
        const seq = version;
        if (!enabled) return;
        const config = await window.RamjicartMode?.();
        if (seq !== version || config?.pausedFeatures?.includes("ads")) return;
        slots.forEach((_,i) => showOwn(i));
        if (!window.IntersectionObserver || !window.RamjicartAPI?.signedIn()) return;
        const loc = window.RamjicartLocation?.get();
        const lat = loc?.latitude ?? loc?.lat, lng = loc?.longitude ?? loc?.lng;
        if (!orderId && (!Number.isFinite(lat) || !Number.isFinite(lng))) return;
        async function prepare(ad) {
            const link = ad.mediaKind && ad.mediaKind !== "legacy"
                ? await campaignCard(ad).ready : spotlightLink(ad);
            return {ad,link,observe:node => watch(node,ad.ticket,seq)};
        }
        async function usable(ads) {
            const results = await Promise.allSettled(ads.map(prepare));
            return results.filter(r=>r.status==="fulfilled").map(r=>r.value);
        }
        if (page === "home") {
            post({page:"hero",lat,lng}).then(async ({ads}) => {
                if (seq !== version || !Array.isArray(ads)) return;
                const offers = await usable(ads.filter(ad=>ad.ticket));
                if (seq === version) window.setHomeOffers?.(offers);
            }).catch(() => {});
        }
        const {ads} = await post(orderId ? {page,orderId} : {page,lat,lng});
        if (seq !== version || !Array.isArray(ads)) return;
        const ready = await usable(ads.slice(0, slots.length));
        if (seq !== version) return;
        ready.forEach(({ad,link},i) => {
            if (page === "order") link.classList.add("rc-premium");
            if (originals[i].getAttribute("href") === "/daily.html") daily.hidden = false;
            slots[i].replaceWith(link);
            slots[i] = link;
            link.onFailure = () => {
                if (seq !== version) return;
                showOwn(i);
                releaseScroll();
            };
            link.start?.();
            if (!ad.house && ad.ticket) watch(link,ad.ticket,seq);
        });
        if (page === "order") showOrderOffers();
    }
    const load = () => refresh().catch(() => {});
    if (page === "order") {
        document.addEventListener("ramjicart:order-ad", ({detail}) => {
            const next = ["cancelled","payment_failed","payment_pending"].includes(detail.status) ? null : detail.id;
            if (orderId === next) return;
            orderId = next;
            enabled = !!next;
            load();
        });
    } else {
        document.addEventListener("ramjicart:location-saved", load);
        document.addEventListener("ramjicart:rewards-ads", e => {
            if (enabled === e.detail) return;
            enabled = e.detail;
            load();
        });
    }
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) releaseScroll();
        else if (page === "order") showOrderOffers();
        monitors.forEach(m => m.measure());
    });
    let pausedAds = false;
    document.addEventListener("ramjicart:mode", e => {
        const paused = !!e.detail.pausedFeatures?.includes("ads");
        if (paused) reset();
        else if (pausedAds) queueMicrotask(load);
        pausedAds = paused;
    });
    window.addEventListener("pagehide",reset);
    window.addEventListener("pageshow", e => { if (e.persisted) load(); });
    if (page === "home" && !window.setHomeOffers && document.readyState !== "complete") document.addEventListener("DOMContentLoaded",load,{once:true});
    else load();
})();
