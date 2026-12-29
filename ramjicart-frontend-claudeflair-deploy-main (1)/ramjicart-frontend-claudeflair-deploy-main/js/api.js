(function () {
    "use strict";

    // This flag drives UI only. The browser owns both HttpOnly credentials.
    const SESSION_KEY = "ramjicart.signedIn";
    try {
        localStorage.removeItem("ramjicart.accessToken");
        localStorage.removeItem("ramjicart.refreshToken");
    } catch { /* Storage may be unavailable. */ }
    function signedIn() {
        try { return localStorage.getItem(SESSION_KEY) === "yes"; }
        catch { return true; }
    }
    function markSession(active) {
        try {
            if (active) localStorage.setItem(SESSION_KEY, "yes");
            else localStorage.removeItem(SESSION_KEY);
        } catch { /* Session cookies are independent of this UI flag. */ }
    }
    const CART_KEY = "ramjicart-cart";
    const originalFetch = window.fetch.bind(window);
    const apiBase = String(API_BASE || "").replace(/\/+$/, "");
    const menuCachePrefix = "ramjicart:menu:";
    const CUSTOMER_LOCATION_KEY = "ramjicart:customer-location";
    const FRIENDLY_API_ERROR = "Kuch gadbad hui, dobara koshish karein";
    let refreshPromise = null;

    if (!apiBase) {
        throw new Error("Set API_BASE in js/config.js before using the API.");
    }

    function apiPath(input) {
        const url = new URL(input instanceof Request ? input.url : input, window.location.href);
        if (url.origin !== location.origin && url.origin !== new URL(apiBase, location.href).origin) return null;
        return url.pathname.startsWith("/api/") ? url.pathname + url.search : null;
    }

    function savedCustomerLocation() {
        const storages = [];
        let local = null;
        let session = null;
        try {
            local = localStorage;
        } catch (error) {
            console.warn("Local storage is unavailable for customer location.", error);
        }
        try {
            session = sessionStorage;
        } catch (error) {
            console.warn("Session storage is unavailable for customer location.", error);
        }
        const candidates = [
            [local, CUSTOMER_LOCATION_KEY],
            [local, "restaurantSearchLocation"],
            [session, CUSTOMER_LOCATION_KEY],
            [session, "restaurantSearchLocation"]
        ];
        for (const [storage, key] of candidates) {
            if (!storage) continue;
            try {
                const raw = storage.getItem(key);
                if (!raw) continue;
                const location = JSON.parse(raw);
                if (location && typeof location === "object") return location;
            } catch (error) {
                console.warn("Saved customer location could not be read.", error);
            }
        }
        return null;
    }

    function withCustomerLocation(path) {
        const url = new URL(path, window.location.origin);
        if (!/^\/api\/customer\/(?:foods(?:\/popular)?|restaurants)$/.test(url.pathname)) {
            return path;
        }
        const isFoodList = /^\/api\/customer\/foods(?:\/popular)?$/.test(url.pathname);
        const restaurantId = url.searchParams.get("restaurantId");
        if ((!isFoodList || !restaurantId) && !url.searchParams.has("v")) {
            url.searchParams.set("v", "2");
        }
        if (isFoodList && restaurantId) return url.pathname + url.search;
        const location = savedCustomerLocation();
        if (!location) return url.pathname + url.search;
        ["latitude", "longitude", "city", "pincode"].forEach(function (key) {
            const value = key === "latitude"
                ? (location.latitude !== undefined ? location.latitude : location.lat)
                : key === "longitude"
                    ? (location.longitude !== undefined ? location.longitude : location.lng)
                    : location[key];
            if (value !== undefined && value !== null && String(value).trim()
                    && !url.searchParams.has(key)) {
                url.searchParams.set(key, String(value).trim());
            }
        });
        return url.pathname + url.search;
    }

    function saveCustomerLocation(location) {
        const source = location && typeof location === "object" ? location : {};
        const rawLatitude = source.latitude !== undefined ? source.latitude : source.lat;
        const rawLongitude = source.longitude !== undefined ? source.longitude : source.lng;
        let latitude = Number(rawLatitude);
        let longitude = Number(rawLongitude);
        const hasCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude)
            && rawLatitude !== null && rawLatitude !== undefined && rawLatitude !== ""
            && rawLongitude !== null && rawLongitude !== undefined && rawLongitude !== "";
        if (hasCoordinates) {
            const previous = savedCustomerLocation();
            const previousRawLatitude = previous && (
                previous.latitude !== undefined ? previous.latitude : previous.lat
            );
            const previousRawLongitude = previous && (
                previous.longitude !== undefined ? previous.longitude : previous.lng
            );
            const previousLatitude = Number(previousRawLatitude);
            const previousLongitude = Number(previousRawLongitude);
            if (previousRawLatitude !== null && previousRawLatitude !== undefined
                    && previousRawLatitude !== "" && previousRawLongitude !== null
                    && previousRawLongitude !== undefined && previousRawLongitude !== ""
                    && Number.isFinite(previousLatitude) && Number.isFinite(previousLongitude)) {
                const radians = Math.PI / 180;
                const deltaLatitude = (latitude - previousLatitude) * radians;
                const deltaLongitude = (longitude - previousLongitude) * radians;
                const haversine = Math.sin(deltaLatitude / 2) ** 2
                    + Math.cos(previousLatitude * radians) * Math.cos(latitude * radians)
                    * Math.sin(deltaLongitude / 2) ** 2;
                const distanceKm = 6371 * 2 * Math.atan2(
                    Math.sqrt(haversine),
                    Math.sqrt(1 - haversine)
                );
                if (distanceKm <= 0.3) {
                    latitude = previousLatitude;
                    longitude = previousLongitude;
                }
            }
            latitude = Number(latitude.toFixed(4));
            longitude = Number(longitude.toFixed(4));
        } else {
            latitude = null;
            longitude = null;
        }
        const normalized = {
            lat: latitude,
            lng: longitude,
            latitude: latitude,
            longitude: longitude,
            label: String(source.label || source.city || source.pincode || "Current location").trim(),
            pincode: String(source.pincode || "").trim(),
            city: String(source.city || "").trim(),
            savedAt: new Date().toISOString()
        };
        const serialized = JSON.stringify(normalized);
        let saved = false;
        try {
            localStorage.setItem(CUSTOMER_LOCATION_KEY, serialized);
            saved = true;
        } catch (error) {
            console.warn("Customer location could not be saved to local storage.", error);
        }
        try {
            sessionStorage.setItem(CUSTOMER_LOCATION_KEY, serialized);
            sessionStorage.setItem("restaurantSearchLocation", serialized);
            saved = true;
        } catch (error) {
            console.warn("Customer location could not be saved to session storage.", error);
        }
        if (!saved) throw new Error("Location could not be saved in this browser.");
        document.dispatchEvent(new CustomEvent("ramjicart:location-saved"));
        return normalized;
    }

    function partnerLoginPath(path) {
        if (path === "/api/advertiser/panel") return "login.html?ads=1";
        if (path.startsWith("/api/delivery/")) return "resturentloginpage.html?partner=delivery";
        if (path.startsWith("/api/restaurant/")) return "resturentloginpage.html";
        return "login.html";
    }

    function requiresAuth(path) {
        return !(
            path === "/api/config/public"
            || path === "/api/auth/whatsapp/send"
            || path === "/api/auth/login"
            || path === "/api/auth/register"
            || path === "/api/restaurant/register"
            || path === "/api/delivery/register"
            || path.startsWith("/api/certificate/verify/")
            || path.startsWith("/api/customer/categories")
            || path.startsWith("/api/customer/foods")
            || path.startsWith("/api/customer/restaurants")
            || path === "/api/payments/cashfree/webhook"
        );
    }

    function responseJson(payload, status) {
        return new Response(JSON.stringify(payload), {
            status: status,
            headers: { "Content-Type": "application/json" }
        });
    }

    function friendlyErrorResponse(status) {
        return responseJson({
            detail: FRIENDLY_API_ERROR,
            message: FRIENDLY_API_ERROR
        }, status);
    }

    function readCart() {
        const raw = localStorage.getItem(CART_KEY);
        if (!raw) return [];
        const items = JSON.parse(raw);
        if (!Array.isArray(items)) throw new Error("Your saved cart could not be read.");
        return items;
    }

    function cartResponse(items) {
        const itemTotal = items.reduce(function (total, item) {
            return total + Number(item.price || 0) * Number(item.quantity || 0);
        }, 0);
        return responseJson({
            items: items,
            itemTotal: Number(itemTotal.toFixed(2)),
            deliveryFee: 0,
            discount: 0,
            total: Number(itemTotal.toFixed(2))
        }, 200);
    }

    function cachedFoods() {
        const foods = [];
        for (let index = 0; index < sessionStorage.length; index += 1) {
            const key = sessionStorage.key(index);
            if (!key || !key.startsWith(menuCachePrefix)) continue;
            const path = key.slice(menuCachePrefix.length);
            let cached;
            try { cached = JSON.parse(sessionStorage.getItem(key)); } catch { continue; }
            if (!cached || Date.now() - cached.savedAt >= menuCacheMs) continue;
            const data = cached && cached.data;
            if (Array.isArray(data?.foods)) foods.push(...data.foods);
            if (Array.isArray(data)
                    && /^\/api\/customer\/foods(?:\/popular)?(?:\?|$)/.test(path)) {
                foods.push.apply(foods, data);
            }
            if (data && Array.isArray(data.shops)) {
                data.shops.forEach(function (shop) {
                    (shop.items || []).forEach(function (food) {
                        foods.push(Object.assign({ restaurantId: shop.id, restaurantName: shop.name }, food));
                    });
                });
            }
        }
        return foods;
    }

    async function findFood(foodId) {
        let food = cachedFoods().find(function (item) {
            return String(item.id) === String(foodId);
        });
        if (food) return food;

        const response = await window.fetch(
            "/api/customer/foods/" + encodeURIComponent(foodId)
        );
        if (!response.ok) throw new Error("Item details could not be loaded. Please reload the menu.");
        food = await response.json();
        if (!food || String(food.id) !== String(foodId)) {
            throw new Error("This item is no longer available.");
        }
        return food;
    }

    function validQuantity(value, unit) {
        if (!Number.isFinite(value) || value > 99) return false;
        return unit === "kg"
            ? value >= 0.05 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-8
            : value >= 1 && Number.isInteger(value);
    }

    async function localCart(path, init) {
        const method = String((init && init.method) || "GET").toUpperCase();
        const parts = path.split("?")[0].split("/").filter(Boolean);
        const itemId = parts.length > 3 ? decodeURIComponent(parts[3]) : null;
        let items = readCart();

        if (method === "GET" && !itemId) return cartResponse(items);

        if (method === "POST" && !itemId) {
            const payload = JSON.parse((init && init.body) || "{}");
            const foodId = payload.foodId || payload.itemId || payload.id;
            if (!foodId) return responseJson({ detail: "Choose an item to add to your cart." }, 400);
            const food = await findFood(foodId);
            if (food.available === false || food.restaurantOpen === false) {
                return responseJson({detail: "This item is currently unavailable."}, 409);
            }
            items = readCart();
            const variant = (food.variants || []).find(function (option) {
                return String(option.id) === String(payload.variantId || "")
                    || String(option.name) === String(payload.variantName || "");
            });
            if ((food.variants || []).length && !variant) {
                return responseJson({ detail: "Choose a valid item variant." }, 400);
            }
            const addonIds = Array.isArray(payload.addonIds) ? payload.addonIds.map(String) : [];
            const addons = addonIds.map(function (id) {
                return (food.addons || []).find(function (option) {
                    return String(option.id) === id;
                });
            });
            if (addons.some(function (addon) { return !addon; })) {
                return responseJson({ detail: "An add-on is no longer available." }, 400);
            }
            const quantity = Number(payload.quantity ?? 1);
            if (!validQuantity(quantity, food.quantityUnit)) {
                return responseJson({ detail: "Enter a valid quantity." }, 400);
            }
            const restaurantId = food.restaurantId || food.restaurant_id || null;
            if (items.length && restaurantId && items[0].restaurantId
                    && String(items[0].restaurantId) !== String(restaurantId)) {
                return responseJson({
                    detail: "Please finish or clear the current restaurant's cart first."
                }, 400);
            }
            const basePrice = variant ? Number(variant.price) : Number(food.price || 0);
            const addonPrice = addons.reduce(function (total, addon) {
                return total + Number(addon.price || 0);
            }, 0);
            const key = [food.id, variant ? variant.id : "", addonIds.slice().sort().join(",")].join(":");
            const existing = items.find(function (item) { return item.id === key; });
            if (existing) {
                const total = Number((Number(existing.quantity) + quantity).toFixed(2));
                if (!validQuantity(total, food.quantityUnit)) {
                    return responseJson({ detail: "Maximum quantity per item is 99." }, 400);
                }
                existing.quantity = total;
            } else {
                items.push({
                    id: key,
                    foodId: food.id,
                    name: food.name,
                    description: food.description || "",
                    image: food.image || "",
                    images: Array.isArray(food.images) ? food.images.slice() : [],
                    price: Number((basePrice + addonPrice).toFixed(2)),
                    quantity: quantity,
                    quantityUnit: food.quantityUnit || "piece",
                    foodType: food.foodType || "",
                    restaurantId: restaurantId,
                    restaurantName: food.restaurantName || "",
                    variantId: variant ? variant.id : "",
                    variantName: variant ? variant.name : "",
                    addonIds: addonIds,
                    addons: addons.map(function (addon) {
                        return { id: addon.id, name: addon.name, price: addon.price };
                    })
                });
            }
        } else if (method === "PUT" && itemId) {
            const payload = JSON.parse((init && init.body) || "{}");
            const item = items.find(function (entry) { return entry.id === itemId; });
            const quantity = Number(payload.quantity);
            if (!item) return responseJson({ detail: "Cart item was not found." }, 404);
            if (!validQuantity(quantity, item.quantityUnit)) {
                return responseJson({ detail: "Enter a valid quantity." }, 400);
            }
            item.quantity = Number(quantity.toFixed(2));
        } else if (method === "DELETE" && itemId) {
            items = items.filter(function (item) { return item.id !== itemId; });
        } else {
            return responseJson({ detail: "Cart operation is not supported." }, 405);
        }

        localStorage.setItem(CART_KEY, JSON.stringify(items));
        const result = await cartResponse(items).json();
        document.dispatchEvent(new CustomEvent("ramjicart:cart-updated", { detail: result }));
        return responseJson(result, 200);
    }

    function requestInit(input, init, path) {
        const source = input instanceof Request ? input : null;
        const options = Object.assign({}, source ? {
            method: source.method,
            headers: source.headers,
            body: source.method === "GET" || source.method === "HEAD" ? undefined : source.clone().body,
            signal: source.signal
        } : {}, init || {});
        const headers = new Headers(options.headers || {});
        const browser = requiresAuth(path) || path.startsWith("/api/auth/");
        if (browser) headers.set("X-Requested-With", "Ramjicart");
        options.headers = headers;
        options.credentials = browser ? "include" : "omit";
        return options;
    }

    async function fetchWithTimeout(url, options) {
        const controller = new AbortController();
        const timeout = window.setTimeout(function () { controller.abort(); }, 15000);
        if (options.signal) {
            if (options.signal.aborted) controller.abort();
            else options.signal.addEventListener("abort", function () { controller.abort(); }, { once: true });
        }
        try {
            return await originalFetch(url, Object.assign({}, options, { signal: controller.signal }));
        } catch (error) {
            if (error.name === "AbortError") {
                throw new Error("The server took too long to respond. Please try again.");
            }
            throw error;
        } finally {
            window.clearTimeout(timeout);
        }
    }

    let widgetScript;
    function loadVerification() {
        if (window.turnstile) return Promise.resolve();
        if (!widgetScript) widgetScript = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            const timer = setTimeout(fail, 15000);
            function fail() {
                clearTimeout(timer);
                widgetScript = null;
                script.remove();
                reject(new Error("Verification unavailable"));
            }
            script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
            script.onerror = fail;
            script.onload = () => {
                clearTimeout(timer);
                if (window.turnstile) resolve();
                else fail();
            };
            document.head.append(script);
        });
        return widgetScript;
    }

    async function verifyBrowser(sitekey, action) {
        await loadVerification();
        const dialog = document.createElement("dialog");
        const slot = document.createElement("div");
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.textContent = "Cancel";
        dialog.append("Verifying your request...", slot, cancel);
        document.body.append(dialog);
        let widget, timer;
        try {
            dialog.showModal();
            return await new Promise((resolve, reject) => {
                const fail = () => {
                    reject(new Error("Verification incomplete"));
                    return true;
                };
                cancel.onclick = fail;
                dialog.oncancel = fail;
                timer = setTimeout(fail, 90000);
                widget = window.turnstile.render(slot, {
                    sitekey, action, appearance: "interaction-only", size: "compact",
                    callback: resolve, retry: "never",
                    "error-callback": fail, "expired-callback": fail, "timeout-callback": fail
                });
            });
        } finally {
            clearTimeout(timer);
            dialog.remove();
            if (widget != null) window.turnstile.remove(widget);
        }
    }

    async function prepareVerification(url, options) {
        const target = new URL(url, location.origin);
        const path = target.pathname.replace(/\/+$/, "");
        if (target.origin !== new URL(apiBase, location.origin).origin ||
            !["/api/auth/login", "/api/auth/register", "/api/auth/whatsapp/send",
              "/api/customer/orders"].includes(path)) return;
        const {turnstile} = await window.RamjicartMode();
        const action = turnstile?.actions?.[path];
        if (!action) return;
        const token = await verifyBrowser(turnstile.siteKey, action);
        options.headers.set("X-Turnstile-Token", token);
        options.redirect = "error";
    }

    async function fetchWithRetry(url, options) {
        if (String(options.method).toUpperCase() === "POST") {
            try {
                await prepareVerification(url, options);
            } catch {
                return responseJson({detail: "Verification incomplete. Please try again."}, 403);
            }
        }
        let lastError;
        const method = String(options.method || "GET").toUpperCase();
        const maxAttempts = method === "GET" || method === "HEAD" ? 2 : 1;
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
            try {
                const response = await fetchWithTimeout(url, options);
                if (response.status < 500 || attempt === maxAttempts - 1) return response;
            } catch (error) {
                lastError = error;
                if (attempt === maxAttempts - 1) throw error;
            }
        }
        if (lastError) throw lastError;
        return friendlyErrorResponse(503);
    }

    async function rotateSession() {
        const response = await fetchWithTimeout(apiBase + "/auth/refresh", {
            method: "POST", credentials: "include",
            headers: { "X-Requested-With": "Ramjicart" }
        });
        if (response.status === 401) return false;
        if (!response.ok) throw new Error("Session service unavailable");
        return (await response.json()).authenticated === true;
    }

    function refreshTokens() {
        if (!refreshPromise) {
            // Prevent parallel tabs from rotating the same refresh cookie at once.
            const rotation = navigator.locks
                ? navigator.locks.request("ramjicart-session", rotateSession)
                : rotateSession();
            refreshPromise = rotation.finally(() => { refreshPromise = null; });
        }
        return refreshPromise;
    }

    const menuPath = /^\/api\/customer\/(?:foods(?:\/popular)?|categories(?:\/[^/?]+)?|restaurants(?:\/[^/?]+)?)(?:\?|$)/;
    const menuCacheMs = 30000;

    function cacheMenuResponse(path, data) {
        const hasData = Array.isArray(data)
            ? data.length > 0
            : data && !data.location_required
                && ["foods", "restaurants", "categories"].some(function (key) {
                    return Array.isArray(data[key]) && data[key].length > 0;
                });
        if (!hasData || (data && data.location_required)) return;
        try {
            const key = menuCachePrefix + path;
            const keys = Object.keys(sessionStorage).filter(k => k.startsWith(menuCachePrefix) && k !== key);
            for (const old of keys.slice(0, Math.max(0, keys.length - 19))) sessionStorage.removeItem(old);
            sessionStorage.setItem(key, JSON.stringify({
                savedAt: Date.now(),
                data: data
            }));
        } catch (error) {
            console.warn("Menu response could not be cached.", error);
        }
    }

    // Share only identical public GETs. Requests with cancellation or custom
    // options must keep their own lifecycle. Each caller gets its own body.
    const pendingMenus = new Map();
    let menuGeneration = 0;

    async function apiFetch(input, init) {
        if (input === "/api/config/public" && (!init?.method || init.method === "GET") && !init?.signal) return websiteConfig();
        if (typeof input !== "string" || init || !menuPath.test(input)) {
            return fetchResource(input, init);
        }
        const key = withCustomerLocation(input);
        const pending = pendingMenus.get(key);
        if (pending) return (await pending).clone();
        const task = fetchResource(input, init);
        pendingMenus.set(key, task);
        try {
            return await task;
        } finally {
            if (pendingMenus.get(key) === task) pendingMenus.delete(key);
        }
    }

    async function fetchResource(input, init) {
        const originalPath = apiPath(input);
        if (!originalPath) return originalFetch(input, init);
        const path = withCustomerLocation(originalPath);
        if (path === "/api/customer/cart" || path.startsWith("/api/customer/cart/")) {
            try {
                return await localCart(path, init);
            } catch (error) {
                return friendlyErrorResponse(400);
            }
        }

        const method = String((init && init.method) || (input instanceof Request ? input.method : "GET")).toUpperCase();
        const generation = menuGeneration;
        const cacheKey = menuCachePrefix + path;
        const cacheable = method === "GET" && menuPath.test(path);
        if (cacheable) {
            try {
                const cached = sessionStorage.getItem(cacheKey);
                if (cached) {
                    const entry = JSON.parse(cached);
                    if (Date.now() - entry.savedAt < menuCacheMs) {
                        return responseJson(entry.data, 200);
                    }
                    sessionStorage.removeItem(cacheKey);
                }
            } catch (error) {
                console.warn("A saved menu response could not be read.", error);
                try {
                    sessionStorage.removeItem(cacheKey);
                } catch (storageError) {
                    console.warn("An unreadable menu response could not be cleared.", storageError);
                }
            }
        }

        const hasSession = requiresAuth(path) && signedIn();
        const url = apiBase + path.slice(4);
        let response;
        try {
            response = await fetchWithRetry(url, requestInit(input, init, path));
            if (response.status === 401 && requiresAuth(path)
                    && !path.includes("auth/refresh")) {
                if (hasSession && await refreshTokens()) {
                    response = await fetchWithRetry(
                        url,
                        requestInit(input, init, path)
                    );
                } else if (path !== "/api/customer/ad" && path !== "/api/customer/rewards" && (hasSession || path !== "/api/auth/me")) {
                    markSession(false);
                    if (!window.location.pathname.endsWith("login.html")) {
                        window.location.assign(partnerLoginPath(path));
                    }
                }
            }
        } catch (error) {
            return friendlyErrorResponse(503);
        }

        const isReport = path.startsWith("/api/restaurant/reports?") &&
            ["csv","pdf"].includes(new URL(path, location.origin).searchParams.get("format"));
        if (!path.endsWith("certificate/download") && !isReport) {
            const contentType = response.headers.get("Content-Type") || "";
            if (!contentType.toLowerCase().includes("application/json")) {
                return friendlyErrorResponse(response.ok ? 502 : response.status);
            }
            if (response.status >= 500) return friendlyErrorResponse(response.status);
            try {
                const data = await response.clone().json();
                if (cacheable && response.ok && generation === menuGeneration) {
                    cacheMenuResponse(path, data);
                }
            } catch (error) {
                return friendlyErrorResponse(response.ok ? 502 : response.status);
            }
        }
        if (response.ok && path === "/api/auth/me") markSession(true);
        if (response.ok && path.endsWith("auth/logout")) {
            markSession(false);
        }
        if (response.ok && (
            path.endsWith("auth/login")
            || path.endsWith("auth/register")
            || path.endsWith("auth/refresh")
        )) {
            const tokens = await response.clone().json().catch(function () { return null; });
            if (tokens && tokens.authenticated) markSession(true);
        }
        if (response.ok && method !== "GET" && (path.startsWith("/api/restaurant/products")
                || path === "/api/restaurant/settings" || path === "/api/customer/orders")) {
            menuGeneration++;
            pendingMenus.clear();
            try {
                for (const key of Object.keys(sessionStorage)) {
                    if (key.startsWith(menuCachePrefix)) sessionStorage.removeItem(key);
                }
            } catch { /* Browsers may disable storage. */ }
        }
        return withClientErrorMessage(response);
    }

    async function apiStreamFetch(input, init) {
        const path = apiPath(input);
        if (!path) return originalFetch(input, init);

        const url = apiBase + path.slice(4);
        const hasSession = requiresAuth(path) && signedIn();
        let response = await originalFetch(url, requestInit(input, init, path));
        if (response.status === 401 && requiresAuth(path)
                && !path.includes("auth/refresh")) {
            if (hasSession && await refreshTokens()) {
                response = await originalFetch(
                    url,
                    requestInit(input, init, path)
                );
            } else if (hasSession || path !== "/api/auth/me") {
                markSession(false);
                if (!window.location.pathname.endsWith("login.html")) {
                    window.location.assign(partnerLoginPath(path));
                }
            }
        }
        return response;
    }

    async function download(path, filename) {
        const response = await apiFetch(path);
        if (!response.ok) {
            const error = await response.json().catch(function () { return {}; });
            throw new Error(error.detail || "The file could not be downloaded.");
        }
        const type = (response.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
        const blob = await response.blob();
        if (!blob.size || (filename.endsWith(".csv") && type !== "text/csv") ||
                (filename.endsWith(".pdf") && type !== "application/pdf")) {
            throw new Error("The server did not return a valid file.");
        }
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 30000);
    }

    async function withClientErrorMessage(response) {
        const contentType = response.headers.get("Content-Type") || "";
        if (response.ok || !contentType.includes("application/json")) return response;
        const payload = await response.clone().json().catch(function () { return null; });
        if (!payload || !payload.detail || payload.message) return response;
        payload.message = payload.detail;
        const headers = new Headers(response.headers);
        headers.delete("Content-Length");
        return new Response(JSON.stringify(payload), {
            status: response.status,
            statusText: response.statusText,
            headers: headers
        });
    }

    let configTask, configTime = 0;
    function applyMode(config) {
        const root = document.documentElement;
        const paused = config.pausedFeatures || [];
        const lite = ["lite","emergency"].includes(config.siteMode);
        root.classList.toggle("rc-lite",lite);
        for (const feature of ["ads","rewards","daily","payment"]) {
            root.classList.toggle("rc-no-"+feature,paused.includes(feature));
        }
        if (!document.getElementById("rc-mode-style")) {
            const style = document.createElement("style");
            style.id = "rc-mode-style";
            style.textContent = `
                html.rc-lite *,html.rc-lite *::before,html.rc-lite *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important;backdrop-filter:none!important;box-shadow:none!important}
                .rc-lite .highlights,.rc-lite .hero-galaxy-canvas,.rc-lite #rc-install,.rc-lite .market,
                .rc-no-ads .rc-promo,.rc-no-ads [data-spotlight],.rc-no-ads a[href$="ads.html"],
                .rc-no-rewards a[href$="rewards.html"],.rc-no-rewards #benefits,
                .rc-no-daily details:has(form[data-action="subscribe"]),.rc-no-daily button[data-do="pay"]{display:none!important}
                #rc-mode-note{display:block;padding:12px 15px;margin:10px auto;border-radius:14px;background:#fff2dd;color:#703609;font:600 14px/1.5 system-ui;max-width:650px}
            `;
            document.head.append(style);
        }
        const main = document.querySelector("main") || document.body;
        let note = document.getElementById("rc-mode-note");
        const info = [];
        if (paused.includes("payment")) info.push("New orders are pay on delivery or pickup. Check existing online payments in Orders.");
        if (paused.includes("daily") && location.pathname.endsWith("daily.html")) info.push("New plans are paused. Existing plans are still available.");
        if (lite && !info.length) info.push("Lite mode is on. You can still browse and order.");
        if (paused.includes("rewards") && location.pathname.endsWith("rewards.html")) info.push("Rewards are temporarily paused.");
        if (info.length) {
            if (!note) {
                note = document.createElement("aside");
                note.id = "rc-mode-note";
                note.setAttribute("role","status");
                const target = main.querySelector("section,form,h1");
                if (target) target.before(note); else main.prepend(note);
            }
            note.textContent = info.join(" ");
        } else note?.remove();
        document.dispatchEvent(new CustomEvent("ramjicart:mode", {detail:config}));
    }
    async function websiteConfig() {
        if (!configTask || Date.now()-configTime > 10000) {
            configTime = Date.now();
            configTask = fetchResource("/api/config/public").then(async response => {
                if (response.ok) {
                    const config = await response.clone().json();
                    if (document.body) applyMode(config);
                    else document.addEventListener("DOMContentLoaded", () => applyMode(config), {once:true});
                }
                else configTime = 0;
                return response;
            });
        }
        return (await configTask).clone();
    }
    window.RamjicartMode = async () => {
        const response = await websiteConfig();
        return response.ok ? response.json() : {};
    };
    if (/\/(?:index|restaurant|product|category|cartpage|daily|rewards|orders|orderpage)?(?:\.html)?$/.test(location.pathname)) {
        window.RamjicartMode().catch(() => {});
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden) window.RamjicartMode().catch(() => {});
        });
    }
    window.fetch = apiFetch;
    window.RamjicartLocation = Object.freeze({
        get: savedCustomerLocation,
        save: saveCustomerLocation
    });
    // A hint triggers a fresh authorized read. Keep polling until a stream actually sends bytes.
    function liveUpdates(path, refresh) {
        let connected = false, stopped = false, pollOnly = false;
        let controller, retryTimer, changeTimer, retry = 3000;
        function notify() {
            if (!changeTimer && !stopped && !document.hidden) {
                changeTimer = setTimeout(() => {
                    changeTimer = null;
                    if (!document.hidden && !stopped) refresh();
                }, 350);
            }
        }
        async function connect() {
            if (controller || document.hidden || stopped || pollOnly) return;
            const active = new AbortController();
            controller = active;
            let watchdog;
            const arm = () => {
                clearTimeout(watchdog);
                watchdog = setTimeout(() => active.abort(), 40000);
            };
            try {
                arm();
                const res = await apiStreamFetch(path, {headers:{Accept:"text/event-stream"},signal:active.signal});
                if ([401,403,404].includes(res.status)) { pollOnly = true; return; }
                if (!res.ok) return;
                if (!(res.headers.get("content-type") || "").includes("text/event-stream")) {
                    pollOnly = true;
                    return;
                }
                const reader = res.body.getReader(), decoder = new TextDecoder();
                let buffer = "";
                while (!active.signal.aborted) {
                    const {done,value} = await reader.read();
                    if (done || active.signal.aborted) return;
                    arm();
                    if (!connected) { connected = true; notify(); }
                    retry = 3000;
                    buffer += decoder.decode(value,{stream:true});
                    const frames = buffer.split(/\r?\n\r?\n/);
                    buffer = frames.pop();
                    if (frames.some(frame => /^event: refresh$/m.test(frame))) notify();
                    if (buffer.length > 8192) return;
                }
            } catch { /* The existing timer is the fallback. */ }
            finally {
                clearTimeout(watchdog);
                active.abort();
                controller = null;
                if (connected) notify();
                connected = false;
                if (!stopped && !document.hidden && !pollOnly) {
                    retryTimer = setTimeout(connect, retry);
                    retry = Math.min(60000, retry*2);
                }
            }
        }
        function pause() {
            clearTimeout(retryTimer);
            clearTimeout(changeTimer);
            changeTimer = null;
            controller?.abort();
            connected = false;
        }
        function visibility() { if (document.hidden) pause(); else connect(); }
        document.addEventListener("visibilitychange", visibility);
        window.addEventListener("pagehide", pause);
        window.addEventListener("pageshow", connect);
        connect();
        return {get connected() { return connected; }, close() {
            stopped = true;
            pause();
            document.removeEventListener("visibilitychange",visibility);
            window.removeEventListener("pagehide",pause);
            window.removeEventListener("pageshow",connect);
        }};
    }
    window.RamjicartAPI = Object.freeze({
        liveUpdates,
        fetch: apiFetch,
        fetchStream: apiStreamFetch,
        download: download,
        sessionKey: SESSION_KEY,
        signedIn: signedIn
    });
})();
