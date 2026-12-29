// One bounded request at a time. Stale responses cannot update a different filter.
window.pageMore = function (host, next, fetchPage, auto = true) {
    host._stopPages?.();
    if (!next) return;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = auto ? "Load more" : "Load older orders";
    button.style.cssText = "display:block;margin:18px auto;padding:12px 22px;border:0;border-radius:24px;background:#075f49;color:white;font:600 15px system-ui;cursor:pointer";
    host.after(button);
    let observer;
    const stop = () => { observer?.disconnect(); button.remove(); };
    host._stopPages = stop;
    button.onclick = async () => {
        if (button.disabled || !button.isConnected) return;
        observer?.disconnect();
        button.disabled = true;
        button.textContent = "Loading…";
        try {
            const done = await fetchPage(next, () => button.isConnected);
            if (button.isConnected) {
                if (done === false) throw Error();
                stop();
            }
        } catch {
            button.disabled = false;
            button.textContent = "Retry loading more";
        }
    };
    if (auto && next === 2 && window.IntersectionObserver) {
        observer = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) button.click();
        }, {rootMargin:"160px"});
        observer.observe(button);
    }
};
window.pageAppend = function (before, after) {
    const seen = new Set(before.map(row => String(row.id)));
    return before.concat(after.filter(row => !seen.has(String(row.id))));
};
