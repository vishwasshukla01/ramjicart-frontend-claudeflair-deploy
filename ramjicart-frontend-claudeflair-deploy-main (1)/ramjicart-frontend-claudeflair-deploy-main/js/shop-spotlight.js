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
    // Built-in artwork remains available without a campaign, login or GPS.
    const designs = {
        home0: ["coins", "Ramji Coins", "Make every bite count", "Explore rewards", "/rewards.html"],
        rewards0: ["local", "Ramjicart", "Hungry? Find a local favourite", "Browse shops", "/"],
        rewards1: ["meals", "Ramjicart Daily", "Your week, one meal at a time", "Explore plans", "/daily.html"],
        rewards2: ["friends", "Ramji Coins", "More fun with friends", "Invite friends", "#invite"],
        order0: ["meals", "Ramjicart Daily", "Plan your next meal", "Explore plans", "/daily.html"],
        order1: ["coins", "Ramji Coins", "Check your rewards", "View rewards", "/rewards.html"]
    };
    let banners = {};
    function artwork(key) {
        const [theme,brand,title,action,href] = designs[key];
        const box = document.createElement("section");
        box.className = "ramji-art art-" + theme;
        const link = document.createElement("a");
        link.href = href;
        link.innerHTML = '<span class="art-picture"></span><span class="art-copy"><small></small><strong></strong><b></b></span>';
        link.querySelector("small").textContent = brand;
        link.querySelector("strong").textContent = title;
        link.querySelector("b").textContent = action + " →";
        box.append(link);
        const picture = link.firstChild;
        const motion = matchMedia("(prefers-reduced-motion: reduce)");
        if (!["home0","rewards0"].includes(key) || !window.IntersectionObserver ||
            motion.matches || navigator.connection?.saveData) return box;
        const toggle = document.createElement("button");
        toggle.type = "button";
        let paused = false, visible = false, timer, frame = 0, movie;
        function update() {
            clearInterval(timer);
            const running = visible && !paused && !document.hidden && box.isConnected;
            toggle.textContent = paused ? "▶" : "Ⅱ";
            toggle.setAttribute("aria-label", (paused ? "Play " : "Pause ") + brand + " banner");
            if (movie) {
                if (running) {
                    if (!movie.src) movie.src = "/images/ramji-market.mp4";
                    movie.play().catch(() => {
                        if (movie && !movie.error && !document.hidden && visible && !paused) {
                            paused = true;
                            update();
                        }
                    });
                } else movie.pause();
            } else if (running) {
                timer = setInterval(() => {
                    frame = (frame + 1) % 4;
                    picture.style.backgroundPosition = ["100% 0","100% 100%","0 0","0 100%"][frame];
                }, 3500);
            }
        }
        if (key === "home0") {
            movie = document.createElement("video");
            movie.muted = movie.playsInline = movie.loop = true;
            movie.onplaying = () => movie.style.opacity = "1";
            movie.onerror = () => { movie.remove(); movie = null; update(); };
            picture.append(movie);
        }
        toggle.onclick = () => { paused = !paused; update(); };
        box.append(toggle);
        const observer = new IntersectionObserver(entries => {
            visible = entries[entries.length-1].intersectionRatio >= .25;
            update();
        }, {threshold:.25});
        box.start = () => {
            update();
            observer.observe(box);
            document.addEventListener("visibilitychange",update);
        };
        box.stop = () => {
            observer.disconnect();
            document.removeEventListener("visibilitychange",update);
            clearInterval(timer);
            visible = false;
            if (movie) { movie.onerror = null; movie.pause(); }
        };
        return box;
    }
    function showOwn(i, useUpload = true) {
        const key = page + i;
        const custom = banners[key];
        const own = custom === false ? document.createElement("div") : artwork(key);
        own.hidden = custom === false;
        own.dataset.spotlight = "";
        own.dataset.page = page;
        if (page === "order" && !own.hidden) own.classList.add("rc-premium");
        if (originals[i].getAttribute("href") === "/daily.html") daily.hidden = !custom;
        slots[i].stop?.();
        slots[i].replaceWith(own);
        slots[i] = own;
        own.start?.();
        if (!useUpload || !custom?.media?.length || !window.IntersectionObserver) return;
        const card = campaignCard({...custom, shop:"Ramjicart", headline:designs[key][2]});
        card.querySelector(".campaign-label").textContent = "Ramjicart";
        card.ready.then(() => {
            if (slots[i] !== own) return card.stop();
            if (page === "order") card.classList.add("rc-premium");
            own.stop?.();
            own.replaceWith(card);
            slots[i] = card;
            card.onFailure = () => { if (slots[i] === card) showOwn(i,false); };
            card.start();
        }).catch(() => card.stop());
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
        banners = config?.ramjiBanners || {};
        const canRequest = window.IntersectionObserver && window.RamjicartAPI?.signedIn();
        const loc = window.RamjicartLocation?.get();
        const lat = loc?.latitude ?? loc?.lat, lng = loc?.longitude ?? loc?.lng;
        const requestAds = canRequest && (orderId || (Number.isFinite(lat) && Number.isFinite(lng)));
        // Delay R2 downloads until we know which slots have a paid campaign.
        slots.forEach((_,i) => showOwn(i,!requestAds));
        if (!requestAds) return;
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
        const result = await post(orderId ? {page,orderId} : {page,lat,lng}).catch(() => null);
        if (seq !== version) return;
        const ads = Array.isArray(result?.ads) ? result.ads : [];
        const ready = await usable(ads.slice(0, slots.length));
        if (seq !== version) return;
        for (let i = ready.length; i < slots.length; i++) {
            if (banners[page+i]) showOwn(i);
        }
        ready.forEach(({ad,link},i) => {
            if (page === "order") link.classList.add("rc-premium");
            if (originals[i].getAttribute("href") === "/daily.html") daily.hidden = false;
            slots[i].stop?.();
            slots[i].replaceWith(link);
            slots[i] = link;
            link.onFailure = () => {
                if (seq !== version || slots[i] !== link) return;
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
