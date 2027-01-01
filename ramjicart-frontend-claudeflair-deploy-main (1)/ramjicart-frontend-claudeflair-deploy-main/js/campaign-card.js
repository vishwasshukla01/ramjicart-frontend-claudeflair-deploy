// Public campaign renderer shared by the advertiser preview and customer pages.
window.campaignCard = function(ad, preview = false) {
    const card = document.createElement("section");
    card.className = "campaign-card";
    const video = ad.mediaKind === "video";
    const carousel = ad.mediaKind === "carousel";
    const label = document.createElement("div");
    label.className = "campaign-label";
    label.textContent = "Sponsored · " + ad.shop;
    const stage = document.createElement("div");
    stage.className = "campaign-stage";
    card.append(label,stage);
    if (ad.mediaKind === "link") {
        const action = document.createElement(preview ? "span" : "a");
        action.className = "campaign-link";
        if (ad.website) {
            const url = new URL(ad.website);
            if (url.protocol !== "https:" || url.username || url.password) throw Error("Invalid website");
            action.href = url.href;
            action.target = "_blank";
            action.rel = "noopener noreferrer sponsored nofollow";
        } else action.href = "/restaurant.html?id=" + encodeURIComponent(ad.id);
        action.textContent = ad.website ? "Visit website ↗" : "View menu →";
        card.append(action);
    }
    let shown = false, timer, index = 0, stopped = false, playing = false;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const media = ad.media.map((url,i) => {
        const el = document.createElement(video ? "video" : "img");
        if (video) {
            el.controls = el.playsInline = el.muted = true;
            el.preload = "auto";
            el.onplaying = () => { playing = true; change(true); };
            el.onpause = el.onwaiting = el.onended = () => { playing = false; change(false); };
        } else {
            el.alt = ad.headline + " · " + (i+1);
            el.tabIndex = 0;
            el.setAttribute("role","button");
            el.setAttribute("aria-label","Enlarge " + el.alt);
            el.onkeydown = event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    el.click();
                }
            };
            el.onclick = () => {
                const dialog = document.createElement("dialog");
                dialog.className = "campaign-zoom";
                dialog.setAttribute("aria-label",el.alt);
                const image = new Image();
                image.src = el.src;
                image.alt = el.alt;
                const close = document.createElement("button");
                close.type = "button";
                close.textContent = "Close ×";
                close.onclick = () => dialog.close();
                dialog.append(image,close);
                card.append(dialog);
                dialog.showModal();
                clearInterval(timer);
                const notify = () => card.dispatchEvent(new Event("campaign-zoom",{bubbles:true}));
                notify();
                dialog.onclose = () => { dialog.remove(); notify(); activity(); };
            };
        }
        el.hidden = i !== 0;
        el.src = url;
        stage.append(el);
        return el;
    });
    function change(ready) {
        card.dataset.ready = String(ready);
        card.dispatchEvent(new Event("adready"));
    }
    function display(n) {
        index = (n+media.length)%media.length;
        media.forEach((el,i) => el.hidden = i !== index);
        const count = card.querySelector("output");
        if (count) count.textContent = (index+1)+" / "+media.length;
    }
    let paused = motion.matches;
    function activity() {
        clearInterval(timer);
        const active = shown && !document.hidden && card.isConnected && !stopped;
        if (video) {
            if (!active) media[0].pause();
            else if (!motion.matches && !preview && !playing) media[0].play().catch(()=>{});
        }
        if (active && carousel && !paused && !card.querySelector("dialog[open]")) timer = setInterval(()=>display(index+1),3000);
    }
    if (carousel) {
        const row = document.createElement("div");
        row.className = "campaign-controls";
        row.innerHTML = '<button type="button" aria-label="Previous photo">‹</button><output></output><button type="button" aria-label="Next photo">›</button><button type="button"></button>';
        stage.append(row);
        const [back,next,toggle] = row.querySelectorAll("button");
        function setPause(state) {
            paused = state;
            toggle.textContent = paused ? "Play" : "Pause";
            activity();
        }
        function move(delta) { setPause(true); display(index+delta); }
        back.onclick = () => move(-1);
        next.onclick = () => move(1);
        toggle.onclick = () => setPause(!paused);
        let start;
        stage.ontouchstart = e => { start = e.touches[0]; e.stopPropagation(); };
        stage.ontouchend = e => {
            e.stopPropagation();
            if (!start) return;
            const dx = e.changedTouches[0].clientX-start.clientX;
            if (Math.abs(dx)>40 && Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-start.clientY)) move(dx<0?1:-1);
        };
        setPause(paused);
        display(0);
    }
    const observer = new IntersectionObserver(entries => {
        shown = entries[entries.length-1].intersectionRatio >= .5;
        activity();
    },{threshold:[0,.5]});
    card.start = () => {
        stopped = false;
        observer.observe(stage);
        document.addEventListener("visibilitychange",activity);
    };
    card.stop = () => {
        card.querySelector("dialog[open]")?.close();
        stopped = true;
        shown = false;
        observer.disconnect();
        document.removeEventListener("visibilitychange",activity);
        activity();
    };
    card.ready = Promise.all(media.map(el => new Promise((resolve,reject) => {
        const timeout = setTimeout(()=>reject(Error("Media timeout")),15000);
        function finish(ok) {
            clearTimeout(timeout);
            if (ok) resolve(); else reject(Error("Check media format and length."));
        }
        el.onerror = () => { finish(false); card.stop(); card.onFailure?.(); };
        if (video) {
            el.onloadeddata = () => finish(el.videoWidth && el.duration > 0 && el.duration <= 30.05);
        } else {
            el.onload = () => finish(el.naturalWidth);
            if (el.complete) finish(el.naturalWidth);
        }
    }))).then(()=>{ if (!video) change(true); return card; });
    return card;
};