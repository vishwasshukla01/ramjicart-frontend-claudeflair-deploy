(() => {
    const key = 'ramji.saved.v1';
    const saved = new Map();
    try {
        for (const entry of JSON.parse(localStorage.getItem(key) || '[]')) {
            if (Array.isArray(entry) && typeof entry[1] === 'string') saved.set(String(entry[0]), entry[1]);
        }
    } catch { /* Private browsing can disable storage. */ }
    const panel = document.querySelector('#savedPanel');
    const toggle = document.querySelector('#showSaved');
    function sync() {
        toggle.textContent = saved.size ? 'Saved ♥ ' + saved.size : 'Saved ♡';
        toggle.setAttribute('aria-expanded', String(!panel.hidden));
        document.querySelectorAll('.save-item').forEach(button => {
            const active = saved.has(button.dataset.item);
            button.textContent = active ? '♥' : '♡';
            button.setAttribute('aria-pressed', String(active));
        });
        const list = document.querySelector('#savedList');
        list.replaceChildren();
        if (!saved.size) list.textContent = 'Tap the heart on a dish to save it here.';
        saved.forEach((name, id) => {
            const link = document.createElement('a');
            link.href = 'product.html?id=' + encodeURIComponent(id);
            link.textContent = name;
            const remove = document.createElement('button');
            remove.textContent = '×';
            remove.setAttribute('aria-label', 'Remove ' + name);
            remove.onclick = () => change(id, name);
            const row = document.createElement('div');
            row.append(link, remove);
            list.append(row);
        });
    }
    function change(id, name) {
        if (saved.has(id)) saved.delete(id);
        else saved.set(id, name);
        try { localStorage.setItem(key, JSON.stringify([...saved])); }
        catch { panel.querySelector('h2').textContent = 'Saved this session'; }
        sync();
    }
    toggle.onclick = () => {
        panel.hidden = !panel.hidden;
        sync();
        if (!panel.hidden) panel.scrollIntoView({block:'center'});
    };
    sync();
    const slides = [
        ['Fresh', 'vegetables', 'vegetables', '0% 0%', /^(vegetables?|veggies)$/],
        ['Fast', 'food', 'fast-food', '100% 0%', /^fast[ -]?food$/],
        ['Everyday', 'groceries', 'groceries', '0% 100%', /^grocer(y|ies)$/],
        ['Seasonal', 'fruits', 'fruits', '100% 100%', /^fruits?$/]
    ];
    const destinations = slides.map(([, , slug]) => 'category.html?slug=' + slug);
    const position = i => (i % 4 * 100 / 3) + '% ' + (Math.floor(i / 4) * 100 / 3) + '%';
    const browse = document.querySelector('#browseSpecial');
    const controls = Array.from(document.querySelectorAll('.slide-controls button'));
    let offers = [], unwatch;
    const brand = document.querySelector('.special .banner-brand');
    const originalBrand = [...brand.childNodes];
    const originalCTA = browse.textContent;
    function slide(i) {
        unwatch?.();
        unwatch = null;
        const previous = banner.querySelector(".campaign-card");
        previous?.stop();
        previous?.remove();
        const offer = offers[i];
        banner.classList.toggle("rc-sponsored", !!offer);
        const art = banner.querySelector(".dish-art");
        if (offer) {
            const {ad,link} = offer;
            if (link.classList.contains("campaign-card")) {
                banner.append(link);
                link.onFailure = () => window.setHomeOffers(offers.filter(o => o && o !== offer));
                controls.forEach((b,j) => b.setAttribute("aria-pressed",String(i === j)));
                link.start();
                unwatch = offer.observe(link);
                return;
            }
            banner.dataset.slide = "2";
            brand.textContent = "Sponsored";
            const headline = document.createElement("em");
            headline.textContent = ad.headline;
            const name = document.createElement("span");
            name.textContent = ad.shop;
            banner.querySelector("h1").replaceChildren(name,headline);
            const photo = link.querySelector("img");
            art.style.backgroundImage = photo ? "url(" + JSON.stringify(photo.src) + ")" : "none";
            art.style.backgroundPosition = "center";
            browse.href = link.href;
            browse.target = link.target;
            browse.rel = link.rel;
            browse.textContent = link.querySelector("b").textContent;
            browse.setAttribute("aria-label", browse.textContent + " " + ad.shop);
            controls.forEach((b,j) => b.setAttribute("aria-pressed",String(i === j)));
            unwatch = offer.observe(banner);
            return;
        }
        brand.replaceChildren(...originalBrand);
        art.style.removeProperty("background-image");
        browse.textContent = originalCTA;
        browse.removeAttribute("target");
        browse.removeAttribute("rel");
        const [title, ending, , photo] = slides[i];
        banner.dataset.slide = String(i);
        const em = document.createElement('em');
        em.textContent = ending;
        banner.querySelector('h1').replaceChildren(title, document.createElement('br'), em);
        banner.querySelector('.dish-art').style.backgroundPosition = photo;
        browse.href = destinations[i];
        browse.setAttribute('aria-label', 'Shop ' + title + ' ' + ending);
        controls.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    }
    const banner = browse.closest('.special');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const pause = document.createElement('button');
    pause.type = 'button';
    pause.className = 'rotation-toggle';
    controls[0].parentElement.append(pause);
    let current = 0, timer, touch, paused = motion.matches;

    function schedule() {
        clearTimeout(timer);
        pause.textContent = paused ? '▶' : 'Ⅱ';
        pause.setAttribute('aria-label', paused ? 'Play slides' : 'Pause slides');
        if (!banner.querySelector("dialog[open]") && !document.documentElement.classList.contains("rc-lite") && offers.length !== 1 && !paused && !document.hidden && !touch && !browse.matches(':focus-visible')) {
            const ad = offers[current]?.ad;
            const wait = ad?.mediaKind === "video" ? 30500 : ad?.mediaKind === "carousel" ? ad.media.length * 3000 : 3000;
            timer = setTimeout(() => show(current + 1), wait);
        }
    }
    function show(index) {
        const size = offers.length || slides.length;
        current = (index + size) % size;
        slide(current);
        if (!motion.matches) {
            for (const part of banner.querySelectorAll('.dish-art, h1')) {
                part.animate([{opacity: 0.2}, {opacity: 1}], {duration: 380, easing: 'ease-out'});
            }
        }
        schedule();
    }
    controls.forEach((button, i) => button.onclick = () => show(i));
    banner.addEventListener("campaign-zoom", schedule);
    pause.onclick = () => { paused = !paused; schedule(); };
    motion.addEventListener('change', () => { paused = motion.matches; schedule(); });
    document.addEventListener('visibilitychange', () => { touch = null; schedule(); });
    browse.addEventListener('focus', schedule);
    browse.addEventListener('blur', schedule);
    banner.addEventListener('touchstart', event => {
        if (event.target.closest('video')) return;
        touch = event.touches.length === 1 ? event.touches[0] : null;
        schedule();
    }, {passive:true});
    banner.addEventListener('touchcancel', () => { touch = null; schedule(); });
    banner.addEventListener('touchend', event => {
        if (!touch) return;
        const end = event.changedTouches[0];
        const dx = end.clientX - touch.clientX;
        const dy = end.clientY - touch.clientY;
        touch = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
            if (event.cancelable) event.preventDefault();
            show(current + (dx < 0 ? 1 : -1));
        } else schedule();
    }, {passive:false});
    const labels = Array.from(controls,b => b.getAttribute("aria-label"));
    window.setHomeOffers = items => {
        banner.classList.toggle("has-campaigns",items.some(item=>item.link.classList.contains("campaign-card")));
        offers = items.length ? [...slides.map(()=>null), ...items.slice(0,4)] : [];
        while (controls.length > slides.length) controls.pop().remove();
        for (let i=slides.length; i<offers.length; i++) {
            const dot = controls[0].cloneNode(false);
            dot.onclick = () => show(i);
            pause.before(dot);
            controls.push(dot);
        }
        controls.forEach((b,i) => {
            b.hidden = !!offers.length && i >= offers.length;
            b.setAttribute("aria-label",offers[i]?.ad.shop || labels[i]);
        });
        pause.parentElement.hidden = offers.length === 1;
        pause.parentElement.setAttribute("aria-label",offers.length ? "Sponsored businesses" : "Featured categories");
        show(offers.length ? slides.length : 0);
    };
    document.addEventListener("ramjicart:mode",schedule);
    slide(0);
    schedule();
    const market = document.querySelector('.market');
    const compact = matchMedia('(max-width:760px)');
    function placeMarket() {
        if (compact.matches) document.querySelector('#popular-food').after(market);
        else document.querySelector('.highlights').append(market);
    }
    compact.addEventListener('change', placeMarket);
    placeMarket();
    market.onclick = event => {
        if (market.getAttribute('href') !== '#categoryList') return;
        event.preventDefault();
        document.getElementById('searchInput').value = 'Vegetables';
        document.getElementById('searchButton').click();
    };
    const photos = [/medical|pharma|medicine/, /grocer/, /fast[ -]?food|burger/, /drink|beverage|juice/, /fruit/, /vegetable|veggie/, /station[ae]ry|school supplies/, /other|miscellaneous/, /meals?|thali/];
    const matches = [/pizza/,/burger|fast food/,/fruit|mango/,/drink|beverage|juice/,/vegetable|veggie/,/dessert|cake|sweet/,/biryani/,/paneer/,/dosa/,/momo/,/grocer|fresh/,/meal|thali/,/italian/,/snack|samosa/];
    window.FreshHome = {
        category(el, name, url) {
            const index = slides.findIndex(slide => slide[4].test(name.trim()));
            if (index >= 0) {
                destinations[index] = url;
                if (!offers.length && current === index) browse.href = url;
            }
            const i = matches.findIndex(pattern => pattern.test(name));
            const tile = photos.findIndex(pattern => pattern.test(name));
            if (tile >= 0 || i < 0) {
                const photo = tile < 0 ? 7 : tile;
                el.textContent = '';
                el.classList.add('store-photo');
                const row = Math.floor(photo / 3);
                el.style.backgroundPosition = [1,50,99][photo % 3] + '% ' + [1,46.5,97][row] + '%';
                if (photo === 5) {
                    el.dataset.shortLabel = 'Veggies';
                    market.href = url;
                }
                if (photo === 6) el.dataset.shortLabel = 'Stationery';
                return;
            }
            if (name === 'vegetables') el.dataset.shortLabel = 'Veggies';
            el.textContent = '';
            el.classList.add('fresh-photo');
            el.style.backgroundPosition = position(i);
            if (i === 4 || (i === 10 && market.getAttribute('href') === '#categoryList')) market.href = url;
        },
        decorate(card, food) {
            if (food.id == null) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'save-item';
            button.dataset.item = String(food.id);
            button.setAttribute('aria-label', 'Save ' + food.name);
            const active = saved.has(button.dataset.item);
            button.textContent = active ? '♥' : '♡';
            button.setAttribute('aria-pressed', String(active));
            button.onclick = event => {
                event.stopPropagation();
                change(button.dataset.item, food.name);
            };
            const wrap = document.createElement('div');
            wrap.className = 'save-holder';
            wrap.append(button);
            card.append(wrap);
        }
    };
})();