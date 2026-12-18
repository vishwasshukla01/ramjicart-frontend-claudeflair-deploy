(function () {
    "use strict";

    const CART_KEY = "ramjicart-cart";

    function items() {
        const saved = localStorage.getItem(CART_KEY);
        if (!saved) return [];
        const cart = JSON.parse(saved);
        if (!Array.isArray(cart)) throw new Error("Your saved cart could not be read.");
        return cart;
    }

    function add(food, quantity, options) {
        const selection = options || {};
        const payload = {
            foodId: food.id,
            quantity: quantity ?? 1,
            variantId: selection.variantId || "",
            variantName: selection.variantName || "",
            addonIds: selection.addonIds || []
        };
        return window.fetch("/api/customer/cart", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        }).then(async function (response) {
            const data = await response.json();
            if (!response.ok) throw new Error(data.detail || "Could not add this item.");
            return data;
        });
    }

    // Count loose groceries once per line and packaged items by piece.
    function count(lines = items()) {
        return lines.reduce((total, item) => {
            const quantity = Number(item.quantity);
            if (!Number.isFinite(quantity) || quantity <= 0) return total;
            return total + (item.quantityUnit === "kg" && !item.variantId ? 1 : quantity);
        }, 0);
    }

    function replaceFromOrder(lines, snapshot) {
        if (JSON.stringify(items()) !== snapshot) throw Error("Your cart changed. Check it before trying again.");
        const unique = new Map();
        for (const line of lines) {
            const id = [line.foodId, line.variantId || "", line.addonIds.slice().sort().join(",")].join(":");
            const quantity = Number(((unique.get(id)?.quantity || 0) + Number(line.quantity)).toFixed(2));
            if (!(quantity > 0 && quantity <= 99)) throw Error("Check the item quantities in the menu.");
            unique.set(id, { ...line, id, quantity, images: [], addons: line.addons.map(a => ({ ...a, price: Number(a.price) })) });
        }
        const next = Array.from(unique.values());
        localStorage.setItem(CART_KEY, JSON.stringify(next));
        document.dispatchEvent(new CustomEvent("ramjicart:cart-updated", { detail: { items: next } }));
    }

    function clear() {
        localStorage.removeItem(CART_KEY);
        document.dispatchEvent(new CustomEvent("ramjicart:cart-updated", {
            detail: { items: [] }
        }));
    }

    window.RamjicartCart = Object.freeze({
        items: items,
        count: count,
        replaceFromOrder: replaceFromOrder,
        add: add,
        clear: clear
    });
})();
