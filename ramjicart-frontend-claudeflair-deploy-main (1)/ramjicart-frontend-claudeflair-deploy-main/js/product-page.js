(function () {
    "use strict";

    const scrollKeyPrefix = "ramjicart:product-source-scroll:";
    const placeholderImage = "images/food-placeholder.svg";

    function sourceScrollKey() {
        return scrollKeyPrefix + window.location.pathname + window.location.search;
    }

    function openProduct(food, distance) {
        if (!food || food.id === undefined || food.id === null) return;
        try {
            sessionStorage.setItem(sourceScrollKey(), String(window.scrollY || 0));
        } catch (error) {
            console.warn("List scroll position could not be saved.", error);
        }
        const query = new URLSearchParams({ id: String(food.id) });
        const distanceKm = distance !== undefined ? distance : food.distance_km;
        if (distanceKm !== null && distanceKm !== undefined && Number.isFinite(Number(distanceKm))) {
            query.set("distance_km", String(distanceKm));
        }
        window.location.href = "product.html?" + query.toString();
    }

    function bindCard(card, food) {
        if (!card || !food || card.dataset.productNavigationBound === "true") return;
        card.dataset.productNavigationBound = "true";
        card.tabIndex = card.tabIndex >= 0 ? card.tabIndex : 0;
        card.setAttribute("role", "link");
        card.setAttribute("aria-label", "View " + (food.name || "food") + " details");
        card.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;
            if (event.target.closest("button, a, input, select, textarea, label")) return;
            event.preventDefault();
            event.stopPropagation();
            openProduct(food);
        });
        card.addEventListener("keydown", function (event) {
            if (event.target !== card || (event.key !== "Enter" && event.key !== " ")) return;
            event.preventDefault();
            openProduct(food);
        });
    }

    window.RamjicartProductPage = Object.freeze({
        bindCard: bindCard,
        open: openProduct
    });

    window.addEventListener("pageshow", function () {
        let savedPosition = null;
        try {
            savedPosition = sessionStorage.getItem(sourceScrollKey());
            if (savedPosition !== null) sessionStorage.removeItem(sourceScrollKey());
        } catch (error) {
            console.warn("Saved list scroll position could not be restored.", error);
        }
        if (savedPosition !== null && Number.isFinite(Number(savedPosition))) {
            window.requestAnimationFrame(function () {
                window.scrollTo(0, Number(savedPosition));
            });
        }
    });

    const root = document.querySelector("[data-product-page]");
    if (!root) return;

    const foodId = new URLSearchParams(window.location.search).get("id");
    const imageElement = document.getElementById("productHeroImage");
    const galleryStage = document.getElementById("productGalleryStage");
    const galleryDots = document.getElementById("productGalleryDots");
    const thumbnails = document.getElementById("productGalleryThumbnails");
    const restaurantLink = document.getElementById("productRestaurantLink");
    const restaurantCrumb = document.getElementById("productRestaurantCrumb");
    const productName = document.getElementById("productName");
    const description = document.getElementById("productDescription");
    const optionsElement = document.getElementById("productOptions");
    const quantityInput = document.getElementById("productQuantity");
    const quantityUnit = document.getElementById("productQuantityUnit");
    const priceElement = document.getElementById("productPrice");
    const actionMessage = document.getElementById("productActionMessage");
    const addButton = document.getElementById("productAddButton");
    const buyButton = document.getElementById("productBuyButton");
    const stickyBar = document.getElementById("productStickyBar");
    const stickyPrice = document.getElementById("stickyProductPrice");
    const stickyButton = document.getElementById("stickyAddButton");
    const loadError = document.getElementById("productLoadError");
    const restaurantGrid = document.getElementById("restaurantRelatedGrid");
    const nearbyGrid = document.getElementById("nearbyRelatedGrid");
    const restaurantSection = document.getElementById("moreFromRestaurant");
    const nearbySection = document.getElementById("youMayLike");
    const relatedLoading = document.getElementById("relatedLoading");
    const relatedMessage = document.getElementById("relatedMessage");
    const relatedSentinel = document.getElementById("relatedSentinel");

    let food = null;
    let photos = [];
    let photoIndex = 0;
    let optionControls = null;
    let relatedOffset = 0;
    let hasMoreRelated = false;
    let loadingRelated = false;
    const shownRelatedIds = new Set();
    let relatedObserver = null;
    let swipeStartX = null;

    function imageUrl(value) {
        if (!value) return placeholderImage;
        return window.RamjicartImageViewer
            ? window.RamjicartImageViewer.resolve(value)
            : value;
    }

    function foodPhotos(item) {
        const values = [];
        [item.image].concat((item.images || []).map(function (image) {
            return typeof image === "string" ? image : image && image.url;
        })).forEach(function (value) {
            if (typeof value !== "string" || !value.trim()) return;
            const resolved = imageUrl(value.trim());
            if (resolved && resolved !== placeholderImage && !values.includes(resolved)) {
                values.push(resolved);
            }
        });
        return values.length ? values : [placeholderImage];
    }

    function setPhoto(index) {
        if (!photos.length) return;
        photoIndex = (index + photos.length) % photos.length;
        imageElement.onerror = function () {
            imageElement.onerror = null;
            imageElement.src = placeholderImage;
        };
        imageElement.src = photos[photoIndex];
        imageElement.alt = (food && food.name ? food.name : "Food") + " photo " + (photoIndex + 1);
        galleryDots.replaceChildren();
        thumbnails.replaceChildren();
        photos.forEach(function (photo, photoNumber) {
            if (photos.length > 1) {
                const dot = document.createElement("button");
                dot.type = "button";
                dot.setAttribute("aria-label", "Show photo " + (photoNumber + 1));
                dot.setAttribute("aria-current", String(photoNumber === photoIndex));
                dot.addEventListener("click", function () { setPhoto(photoNumber); });
                galleryDots.appendChild(dot);

                const thumbnailButton = document.createElement("button");
                thumbnailButton.type = "button";
                thumbnailButton.setAttribute("aria-label", "Show photo " + (photoNumber + 1));
                thumbnailButton.setAttribute("aria-current", String(photoNumber === photoIndex));
                const thumbnail = document.createElement("img");
                thumbnail.src = photo;
                thumbnail.alt = "";
                thumbnail.onerror = function () {
                    thumbnail.onerror = null;
                    thumbnail.src = placeholderImage;
                };
                thumbnailButton.appendChild(thumbnail);
                thumbnailButton.addEventListener("click", function () { setPhoto(photoNumber); });
                thumbnails.appendChild(thumbnailButton);
            }
        });
        document.querySelector(".gallery-previous").hidden = photos.length < 2;
        document.querySelector(".gallery-next").hidden = photos.length < 2;
    }

    function selection() {
        return optionControls ? optionControls.selection() : { variantId: "", addonIds: [] };
    }

    function selectedUnitPrice() {
        const selected = selection();
        const variant = (food.variants || []).find(function (option) {
            return String(option.id) === String(selected.variantId);
        });
        const addonTotal = (food.addons || []).filter(function (addon) {
            return selected.addonIds.includes(String(addon.id));
        }).reduce(function (total, addon) {
            return total + Number(addon.price || 0);
        }, 0);
        const amount = Number(variant ? variant.price : food.price || 0) + addonTotal;
        return amount * Number(quantityInput.value || 0);
    }

    function updatePrice() {
        if (!food) return;
        const price = selectedUnitPrice();
        const formatted = "₹" + price.toFixed(2);
        priceElement.textContent = formatted;
        stickyPrice.textContent = formatted;
    }

    function isFoodAvailable() {
        return food && food.available !== false
            && food.restaurantOpen !== false
            && food.restaurantAcceptingOrders !== false;
    }

    function validateSelection() {
        if (optionControls && !optionControls.hasRequiredVariant()) {
            actionMessage.textContent = "Choose an item variant first.";
            return false;
        }
        const quantity = Number(quantityInput.value);
        if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 99
                || (food.quantityUnit !== "kg" && !Number.isInteger(quantity))) {
            actionMessage.textContent = "Enter a valid quantity.";
            return false;
        }
        return true;
    }

    async function addItem(button, buyNow) {
        if (!isFoodAvailable() || !validateSelection()) return false;
        button.disabled = true;
        const previousText = button.textContent;
        button.textContent = buyNow ? "Please wait..." : "Adding...";
        actionMessage.textContent = "";
        try {
            await window.RamjicartCart.add(food, Number(quantityInput.value), selection());
            if (buyNow) {
                window.location.href = "checkout.html";
            } else {
                actionMessage.textContent = "Added to your cart.";
                button.textContent = "Added ✓";
                window.setTimeout(function () {
                    button.textContent = previousText;
                    button.disabled = !isFoodAvailable();
                }, 1000);
            }
            return true;
        } catch (error) {
            actionMessage.textContent = error.message || "Kuch gadbad hui, dobara koshish karein";
            button.textContent = previousText;
            button.disabled = !isFoodAvailable();
            return false;
        }
    }

    function setError(message, retry) {
        loadError.replaceChildren(document.createTextNode(
            message || "Kuch gadbad hui, dobara koshish karein"
        ));
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Retry";
        button.addEventListener("click", retry);
        loadError.appendChild(button);
        loadError.hidden = false;
    }

    function renderFood(item) {
        food = item;
        photos = foodPhotos(item);
        setPhoto(0);
        productName.textContent = item.name || "Food";
        document.getElementById("productBreadcrumbName").textContent = item.name || "Food";
        document.title = (item.name || "Food") + " | Ramjicart";
        document.querySelector('meta[name="description"]').content =
            (item.description || item.name || "Food") + " on Ramjicart.";
        window.detailSEO?.("product", foodId);
        description.textContent = item.description || "";
        description.hidden = !item.description;
        const restaurantName = item.restaurantName || "Restaurant";
        restaurantLink.textContent = restaurantName;
        const restaurantHref = item.restaurantId
            ? "restaurant.html?id=" + encodeURIComponent(item.restaurantId)
            : "resturentpage.html";
        restaurantLink.href = restaurantHref;
        restaurantCrumb.textContent = restaurantName;
        restaurantCrumb.href = restaurantHref;
        const type = document.getElementById("productType");
        const category = String(item.category || "").toLowerCase().replace(/[\s_-]+/g, "");
        const typeLabel = /nonveg|nonvegetarian/.test(category)
            ? "Non-veg"
            : /^(veg|vegetarian)$/.test(category) || item.veg === true
                ? "Veg"
                : item.veg === false ? "Non-veg" : "";
        type.textContent = typeLabel ? "● " + typeLabel : "";
        type.classList.toggle("is-non-veg", typeLabel === "Non-veg");
        type.hidden = !typeLabel;

        const distance = new URLSearchParams(window.location.search).get("distance_km");
        const distanceElement = document.getElementById("productDistance");
        if (distance !== null && Number.isFinite(Number(distance))) {
            distanceElement.textContent = Number(distance).toFixed(1) + " km away";
            distanceElement.hidden = false;
        }
        const availability = document.getElementById("productAvailability");
        const open = item.restaurantOpen !== false && item.restaurantAcceptingOrders !== false;
        availability.textContent = item.available === false
            ? "Currently unavailable"
            : open ? "Open for orders" : "Restaurant currently closed";
        availability.classList.toggle("is-closed", !isFoodAvailable());

        optionsElement.replaceChildren();
        optionControls = window.RamjicartProductDetail.renderOptions(item, optionsElement);
        optionsElement.onchange = updatePrice;

        const weighted = item.quantityUnit === "kg" && !(item.variants || []).length;
        quantityInput.disabled = false;
        quantityInput.value = "1";
        quantityInput.min = weighted ? "0.05" : "1";
        quantityInput.step = weighted ? "0.01" : "1";
        quantityUnit.textContent = weighted ? "(kg)" : "";
        quantityInput.oninput = updatePrice;
        const distanceKm = item.distance_km;
        const storedDistance = new URLSearchParams(window.location.search).get("distance_km");
        const displayDistance = storedDistance !== null ? storedDistance : distanceKm;
        if (displayDistance !== null && displayDistance !== undefined
                && Number.isFinite(Number(displayDistance))) {
            distanceElement.textContent = Number(displayDistance).toFixed(1) + " km away";
            distanceElement.hidden = false;
        }

        const enabled = isFoodAvailable();
        addButton.disabled = !enabled;
        buyButton.disabled = !enabled;
        stickyButton.disabled = !enabled;
        actionMessage.textContent = enabled
            ? ""
            : item.available === false
                ? "This product is currently unavailable."
                : "This restaurant is currently closed.";
        addButton.textContent = "Add to Cart";
        buyButton.textContent = "Buy now";
        stickyButton.textContent = "Add to Cart";
        stickyBar.hidden = false;
        loadError.hidden = true;
        updatePrice();
    }

    function relatedCard(item) {
        const card = document.createElement("article");
        card.className = "related-product-card";
        const image = document.createElement("img");
        image.loading = "lazy";
        image.src = imageUrl(item.image);
        image.alt = item.name || "Food";
        image.onerror = function () {
            image.onerror = null;
            image.src = placeholderImage;
        };
        const content = document.createElement("div");
        content.className = "related-product-card-content";
        const title = document.createElement("h3");
        title.textContent = item.name || "Food";
        const venue = document.createElement("p");
        venue.textContent = item.restaurantName || "";
        const price = document.createElement("strong");
        price.textContent = "₹" + Number(item.price || 0).toFixed(2);
        content.append(title, venue, price);
        card.append(image, content);
        bindCard(card, item);
        return card;
    }

    function updateCartLink() {
        const link = document.querySelector(".product-cart-link");
        if (!link) return;
        try {
            const count = window.RamjicartCart.count();
            link.textContent = count ? "🛒 Cart (" + count + ")" : "🛒 Cart";
        } catch {
            link.textContent = "🛒 Cart";
        }
    }
    document.addEventListener("ramjicart:cart-updated", updateCartLink);
    window.addEventListener("storage", updateCartLink);
    window.addEventListener("pageshow", updateCartLink);
    updateCartLink();

    async function menuItems(source) {
        const params = new URLSearchParams(source.params);
        params.set("page", source.next);
        const response = await fetch("/api/customer/foods?" + params.toString());
        if (!response.ok) throw new Error("Menu unavailable");
        const data = await response.json();
        source.next = data.nextPage || null;
        return Array.isArray(data) ? data : data.foods || [];
    }

    async function loadRelated() {
        if (loadingRelated) return;
        loadingRelated = true;
        relatedLoading.hidden = false;
        relatedMessage.replaceChildren();
        const location = window.RamjicartLocation?.get();
        const nearby = new URLSearchParams();
        if (location) {
            const lat = location.latitude ?? location.lat;
            const lng = location.longitude ?? location.lng;
            if (lat != null && lng != null && lat !== "" && lng !== "") {
                nearby.set("latitude", lat);
                nearby.set("longitude", lng);
            }
            if (location.city) nearby.set("city", location.city);
            if (location.pincode) nearby.set("pincode", location.pincode);
        }
        try {
            const sources = [];
            if (food.restaurantId) sources.push({params:new URLSearchParams({restaurantId:food.restaurantId}),next:1});
            if (nearby.size) sources.push({params:nearby,next:1});
            const seen = new Set([String(food.id)]);
            const items = [];
            restaurantGrid.replaceChildren();
            nearbyGrid.replaceChildren();
            restaurantSection.hidden = nearbySection.hidden = true;
            async function showMore() {
                relatedMessage.replaceChildren();
                let failed = false;
                if (!items.length) {
                    const results = await Promise.allSettled(sources.filter(s => s.next).map(menuItems));
                    failed = results.some(r => r.status === "rejected");
                    for (const item of results.flatMap(result => result.value || [])) {
                        if (item.id && item.available !== false && !seen.has(String(item.id))) {
                            items.push(item);
                            seen.add(String(item.id));
                        }
                    }
                }
                for (const item of items.splice(0, 12)) {
                    const same = String(item.restaurantId) === String(food.restaurantId);
                    const grid = same ? restaurantGrid : nearbyGrid;
                    grid.appendChild(relatedCard(item));
                    (same ? restaurantSection : nearbySection).hidden = false;
                }
                if (items.length || sources.some(s => s.next)) {
                    const more = document.createElement("button");
                    more.textContent = failed ? "Retry" : "Show more";
                    more.addEventListener("click", showMore);
                    relatedMessage.appendChild(more);
                }
            }
            await showMore();
            if (seen.size === 1 && !sources.some(s => s.next)) relatedMessage.textContent = "No other products available right now.";
        } catch {
            relatedMessage.textContent = "Could not load more products. ";
            const retry = document.createElement("button");
            retry.textContent = "Retry";
            retry.addEventListener("click", loadRelated);
            relatedMessage.appendChild(retry);
        } finally {
            loadingRelated = false;
            relatedLoading.hidden = true;
        }
    }

    function setLoadFailure(error) {
        stickyBar.hidden = true;
        productName.textContent = "Food details unavailable";
        setError(error && error.message, loadFood);
    }

    function loadFood() {
        if (!foodId) {
            setLoadFailure(new Error("Food item was not found."));
            return;
        }
        loadError.hidden = true;
        fetch("/api/customer/foods/" + encodeURIComponent(foodId))
            .then(async function (response) {
                const payload = await response.json();
                if (!response.ok) throw new Error(payload.detail || "Food details could not be loaded.");
                return payload;
            })
            .then(function (payload) {
                renderFood(payload);
                loadRelated();
            })
            .catch(setLoadFailure);
    }

    document.querySelector(".gallery-previous").addEventListener("click", function () {
        setPhoto(photoIndex - 1);
    });
    document.querySelector(".gallery-next").addEventListener("click", function () {
        setPhoto(photoIndex + 1);
    });
    galleryStage.addEventListener("touchstart", function (event) {
        swipeStartX = event.changedTouches[0].clientX;
    }, { passive: true });
    galleryStage.addEventListener("touchend", function (event) {
        if (swipeStartX === null || photos.length < 2) return;
        const distance = event.changedTouches[0].clientX - swipeStartX;
        if (Math.abs(distance) > 40) setPhoto(photoIndex + (distance < 0 ? 1 : -1));
        swipeStartX = null;
    }, { passive: true });
    addButton.addEventListener("click", function () { addItem(addButton, false); });
    buyButton.addEventListener("click", function () { addItem(buyButton, true); });
    stickyButton.addEventListener("click", function () { addItem(stickyButton, false); });

    loadFood();
})();
