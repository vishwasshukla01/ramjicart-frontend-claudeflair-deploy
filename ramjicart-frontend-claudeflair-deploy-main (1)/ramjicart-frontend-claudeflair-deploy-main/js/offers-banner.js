(function () {
    "use strict";

    const apiRoot = String(typeof API_BASE !== "undefined"
        ? API_BASE
        : (typeof API_URL !== "undefined" ? API_URL + "/api" : "")).replace(/\/+$/, "");
    const deviceKey = "ramjicart.ads.deviceId";
    let activeRotation = 0;
    let renderSequence = 0;

    function pauseRotation() {
        if (activeRotation) window.clearInterval(activeRotation);
        activeRotation = 0;
    }

    function currentPincode() {
        const location = window.RamjicartLocation && window.RamjicartLocation.get();
        return location && /^\d{6}$/.test(location.pincode || "")
            ? location.pincode
            : "";
    }

    function getDeviceId() {
        try {
            let deviceId = localStorage.getItem(deviceKey);
            if (!deviceId) {
                deviceId = "device-" + (window.crypto && crypto.randomUUID
                    ? crypto.randomUUID()
                    : Math.random().toString(36).slice(2) + Date.now().toString(36));
                localStorage.setItem(deviceKey, deviceId);
            }
            return deviceId;
        } catch (error) {
            console.warn("Offers banner device id could not be persisted.", error);
            return "device-session-" + Date.now().toString(36);
        }
    }

    function makeInfo(label, value) {
        const box = document.createElement("div");
        box.className = "promo-offers-banner__info";
        const title = document.createElement("span");
        title.textContent = label;
        const detail = document.createElement("strong");
        detail.textContent = value;
        box.append(title, detail);
        return box;
    }

    async function renderBanner(container) {
        const requestSequence = ++renderSequence;
        pauseRotation();
        if (!apiRoot) {
            console.error("Offers banner could not load because the API URL is not configured.");
            return;
        }
        const query = new URLSearchParams({
            placement: "OFFERS",
            pincode: currentPincode(),
            device_id: getDeviceId()
        });
        const rawFetch = window.ramjicartAdsFetch || window.fetch.bind(window);
        try {
            const response = await rawFetch(apiRoot + "/ads?" + query.toString(), {
                cache: "no-store",
                credentials: "omit"
            });
            if (!response.ok) throw new Error("Offer feed returned HTTP " + response.status + ".");
            const payload = await response.json();
            if (requestSequence !== renderSequence) return;
            const offers = Array.isArray(payload.ads) ? payload.ads : [];
            if (!offers.length) {
                container.hidden = true;
                return;
            }

            container.replaceChildren();
            const track = document.createElement("div");
            track.className = "promo-offers-banner__track";
            const dots = document.createElement("div");
            dots.className = "promo-offers-banner__dots";
            dots.setAttribute("aria-label", "Offer slides");
            let activeIndex = 0;
            function paint() {
                Array.from(track.children).forEach(function (slide, index) {
                    slide.hidden = index !== activeIndex;
                });
                Array.from(dots.children).forEach(function (dot, index) {
                    dot.setAttribute("aria-current", String(index === activeIndex));
                });
            }

            offers.forEach(function (offer, index) {
                const slide = document.createElement("article");
                slide.className = "promo-offers-banner__slide";
                slide.hidden = index !== 0;
                const label = document.createElement("p");
                label.className = "promo-offers-banner__label";
                label.textContent = "Ramjicart · Offers";
                const headline = document.createElement("h2");
                headline.textContent = offer.title || "Make your next meal more rewarding";
                const details = document.createElement("div");
                details.className = "promo-offers-banner__details";
                details.append(
                    makeInfo("Min order", "Varies by offer"),
                    Object.assign(document.createElement("span"), {
                        className: "promo-offers-banner__plus",
                        textContent: "+"
                    }),
                    makeInfo("Offer", "Explore available deals")
                );
                const link = document.createElement("a");
                link.className = "promo-offers-banner__button";
                link.href = "offers.html";
                link.innerHTML = "See all offers <span aria-hidden=\"true\">→</span>";
                slide.append(label, headline, details, link);
                track.appendChild(slide);

                if (offers.length > 1) {
                    const dot = document.createElement("button");
                    dot.type = "button";
                    dot.className = "promo-offers-banner__dot";
                    dot.setAttribute("aria-label", "Show offer " + (index + 1));
                    dot.addEventListener("click", function () {
                        pauseRotation();
                        activeIndex = index;
                        paint();
                    });
                    dots.appendChild(dot);
                }
            });
            container.append(track);
            if (offers.length > 1) {
                container.append(dots);
                activeRotation = window.setInterval(function () {
                    activeIndex = (activeIndex + 1) % offers.length;
                    paint();
                }, 4000);
            }
            container.hidden = false;
            paint();
        } catch (error) {
            if (requestSequence === renderSequence) {
                container.hidden = true;
                console.error("Offers banner could not be loaded.", error);
            }
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        const container = document.querySelector("[data-offer-banner]");
        if (!container) return;
        container.addEventListener("pointerdown", pauseRotation);
        container.addEventListener("touchstart", pauseRotation, { passive: true });
        renderBanner(container);
        document.addEventListener("ramjicart:location-changed", function () {
            renderBanner(container);
        });
    });
})();
