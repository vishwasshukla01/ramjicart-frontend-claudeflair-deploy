(() => {
    "use strict";
    const page = document.body.dataset.page;
    if (page === "index" && location.hash === "#orderHistory") { location.replace("orders.html"); return; }
    const dock = document.createElement("nav");
    dock.className = "rc-dock";
    dock.setAttribute("aria-label", "Shopping");
    const destinations = [
        ["Home", "index.html", "M3 10 12 3l9 7v10H15v-7H9v7H3Z"],
        ["Shops", "resturentpage.html", "M4 11v10h16V11M2 8l2-5h16l2 5a3.33 3.33 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 8ZM9 21v-6h6v6"],
        ["Cart", "cartpage.html", "M2 3h3l3 12h11l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 0 1 2 0M20 20a1 1 0 1 1-2 0 1 1 0 0 1 2 0"],
        ["Orders", "orders.html", "M5 3h14v18l-3-2-4 2-4-2-3 2ZM9 8h6M9 12h5"],
        ["Help", "contact.html", "M3 14v-3a9 9 0 0 1 18 0v5q0 5-7 5M3 11h4v7H5q-2 0-2-2ZM21 11h-4v7h3"]
    ];
    if (page === "index") destinations[4] = ["Rewards", "rewards.html", "M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 5 -2 12 8C19 -2 22 8 12 8"];
    for (const [label, url, path] of destinations) {
        const link = document.createElement("a");
        link.href = url;
        link.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
        link.append(label);
        dock.append(link);
    }
    const badge = document.createElement("b");
    dock.children[2].append(badge);
    function sync() {
        const current = page === "index" ? 0
            : page === "cartpage" ? 2 : ["orderpage", "orders"].includes(page) ? 3 : 1;
        for (const link of dock.children) link.removeAttribute("aria-current");
        dock.children[current].setAttribute("aria-current", "page");
        try {
            const count = window.RamjicartCart.count();
            badge.textContent = count > 99 ? "99+" : count || "";
        } catch { badge.textContent = ""; }
    }
    document.body.append(dock);
    document.body.classList.add("has-dock");
    document.addEventListener("ramjicart:cart-updated", sync);
    for (const event of ["pageshow", "storage", "hashchange"]) window.addEventListener(event, sync);
    sync();
})();
