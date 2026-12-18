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
        ['Local favourites', 'Pizza night,', 'any night.', 12, 'Pizza'],
        ['From local kitchens', 'Dinner', 'is served.', 11, 'Thali'],
        ['Sweet treats', 'Room for', 'dessert?', 5, 'Cake']
    ];
    const position = i => (i % 4 * 100 / 3) + '% ' + (Math.floor(i / 4) * 100 / 3) + '%';
    const browse = document.querySelector('#browseSpecial');
    const controls = document.querySelectorAll('.slide-controls button');
    function slide(i) {
        const [tag, title, ending, photo, query] = slides[i];
        document.querySelector('.special small').textContent = tag;
        const em = document.createElement('em');
        em.textContent = ending;
        document.querySelector('.special h1').replaceChildren(title, document.createElement('br'), em);
        document.querySelector('.dish-art').style.backgroundPosition = position(photo);
        controls.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
        browse.onclick = event => {
            event.preventDefault();
            document.querySelector('#searchInput').value = query;
            document.querySelector('#searchButton').click();
        };
    }
    controls.forEach((b,i) => b.onclick = () => slide(i));
    slide(0);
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
    const matches = [/pizza/,/burger|fast food/,/fruit|mango/,/drink|beverage|juice/,/vegetable|veggie/,/dessert|cake|sweet/,/biryani/,/paneer/,/dosa/,/momo/,/grocer|fresh/,/meal|thali/,/italian/,/snack|samosa/];
    window.FreshHome = {
        category(el, name, url) {
            const i = matches.findIndex(pattern => pattern.test(name));
            if (i < 0) return;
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