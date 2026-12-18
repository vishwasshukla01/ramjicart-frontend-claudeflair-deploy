// Build a stable address after the page data loads, excluding location and tracking parameters.
window.detailSEO = function (page, key, description) {
    if (!key) return;
    const url = new URL(page, "https://ramjicart.in/");
    url.searchParams.set(page === "category" ? "slug" : "id", key);
    function ensure(tag, attr, value) {
        const found = document.head.querySelector(tag + '[' + attr + '="' + value + '"]');
        if (found) return found;
        const node = document.createElement(tag);
        node.setAttribute(attr, value);
        document.head.append(node);
        return node;
    }
    ensure("link", "rel", "canonical").href = url.href;
    const meta = ensure("meta", "name", "description");
    if (description) meta.content = description;
    ensure("meta", "property", "og:url").content = url.href;
    ensure("meta", "property", "og:title").content = document.title;
    ensure("meta", "property", "og:description").content = meta.content;
};
