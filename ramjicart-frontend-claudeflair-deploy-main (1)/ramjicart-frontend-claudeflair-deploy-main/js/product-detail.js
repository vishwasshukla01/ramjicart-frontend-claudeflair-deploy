(function () {
    "use strict";

    let dialog;
    let bodyOverflow = "";
    let historyEntry = false;
    let activePhotos = [];
    let photoIndex = 0;

    function getDialog() {
        if (dialog) return dialog;
        dialog = document.createElement("dialog");
        dialog.className = "product-detail-dialog";
        dialog.setAttribute("aria-label", "Product details");
        dialog.innerHTML = `
            <div class="product-detail-panel">
                <button class="product-detail-close" type="button" aria-label="Close product details">×</button>
                <div class="product-detail-gallery">
                    <button class="product-detail-previous" type="button" aria-label="Previous photo" hidden>‹</button>
                    <img class="product-detail-photo" alt="">
                    <button class="product-detail-next" type="button" aria-label="Next photo" hidden>›</button>
                </div>
                <div class="product-detail-dots" aria-label="Product photos"></div>
                <h2 class="product-detail-name"></h2>
                <p class="product-detail-restaurant"></p>
                <p class="product-detail-category"></p>
                <p class="product-detail-description"></p>
                <div class="product-detail-options"></div>
                <label class="product-detail-quantity-label">Quantity
                    <input class="product-detail-quantity" type="number" min="1" step="1" value="1">
                </label>
                <p class="product-detail-price"></p>
                <p class="product-detail-message" role="status" aria-live="polite"></p>
                <button class="product-detail-add" type="button">Add to Cart</button>
            </div>`;
        document.body.appendChild(dialog);

        dialog.querySelector(".product-detail-close").addEventListener("click", closeDialog);
        dialog.querySelector(".product-detail-previous").addEventListener("click", function () {
            showPhoto(photoIndex - 1);
        });
        dialog.querySelector(".product-detail-next").addEventListener("click", function () {
            showPhoto(photoIndex + 1);
        });
        dialog.addEventListener("click", function (event) {
            if (event.target === dialog) closeDialog();
        });
        dialog.addEventListener("cancel", function (event) {
            event.preventDefault();
            closeDialog();
        });
        dialog.addEventListener("close", restorePage);
        const photo = dialog.querySelector(".product-detail-photo");
        let touchStartX = null;
        photo.addEventListener("touchstart", function (event) {
            touchStartX = event.changedTouches[0].clientX;
        }, { passive: true });
        photo.addEventListener("touchend", function (event) {
            if (touchStartX === null || activePhotos.length < 2) return;
            const delta = event.changedTouches[0].clientX - touchStartX;
            if (Math.abs(delta) > 40) showPhoto(photoIndex + (delta < 0 ? 1 : -1));
            touchStartX = null;
        }, { passive: true });
        window.addEventListener("popstate", function () {
            if (dialog.open) closeDialog(false);
        });
        return dialog;
    }

    function restorePage() {
        document.body.style.overflow = bodyOverflow;
        if (historyEntry) {
            historyEntry = false;
            window.history.back();
        }
    }

    function closeDialog(goBack) {
        if (!dialog || !dialog.open) return;
        if (goBack === false) historyEntry = false;
        if (typeof dialog.close === "function") dialog.close();
        else {
            dialog.removeAttribute("open");
            restorePage();
        }
    }

    function showPhoto(index) {
        if (!activePhotos.length) return;
        photoIndex = (index + activePhotos.length) % activePhotos.length;
        const currentDialog = getDialog();
        const image = currentDialog.querySelector(".product-detail-photo");
        image.src = activePhotos[photoIndex];
        image.onerror = function () {
            this.onerror = null;
            this.src = "images/food-placeholder.svg";
        };
        currentDialog.querySelector(".product-detail-previous").hidden = activePhotos.length < 2;
        currentDialog.querySelector(".product-detail-next").hidden = activePhotos.length < 2;
        const dots = currentDialog.querySelector(".product-detail-dots");
        dots.replaceChildren();
        if (activePhotos.length > 1) {
            activePhotos.forEach(function (_url, index) {
                const dot = document.createElement("button");
                dot.type = "button";
                dot.className = "product-detail-dot" + (index === photoIndex ? " active" : "");
                dot.setAttribute("aria-label", "Show photo " + (index + 1));
                dot.addEventListener("click", function () { showPhoto(index); });
                dots.appendChild(dot);
            });
        }
    }

    function renderOptions(food, target) {
        target.replaceChildren();
        let variantSelect = null;
        const addonInputs = [];
        (food.variants || []).forEach(function (variant) {
            if (!variantSelect) {
                variantSelect = document.createElement("select");
                variantSelect.setAttribute("aria-label", "Choose an item variant");
                variantSelect.appendChild(new Option("Choose an option", ""));
                target.appendChild(variantSelect);
            }
            variantSelect.add(new Option(
                variant.name + " — ₹" + Number(variant.price).toFixed(2),
                variant.id
            ));
        });
        (food.addons || []).forEach(function (addon) {
            const label = document.createElement("label");
            label.className = "product-detail-addon";
            const input = document.createElement("input");
            input.type = "checkbox";
            input.value = addon.id;
            label.append(input, document.createTextNode(
                addon.name + " (+₹" + Number(addon.price).toFixed(2) + ")"
            ));
            target.appendChild(label);
            addonInputs.push(input);
        });
        return {
            selection: function () {
                return {
                    variantId: variantSelect ? variantSelect.value : "",
                    addonIds: addonInputs.filter(function (input) {
                        return input.checked;
                    }).map(function (input) { return input.value; })
                };
            },
            hasRequiredVariant: function () {
                return !variantSelect || Boolean(variantSelect.value);
            }
        };
    }

    function bind(card, food, addItem) {
        if (!card || !food || typeof addItem !== "function") return;
        card.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) return;
            if (event.target.closest("button, a, input, select, textarea, label")) return;
            event.preventDefault();
            event.stopPropagation();
            open(food, addItem);
        });
    }

    function open(food, addItem) {
        const currentDialog = getDialog();
        const photos = [];
        [food.image].concat((food.images || []).map(function (image) {
            return typeof image === "string" ? image : image && image.url;
        })).forEach(function (url) {
            if (typeof url !== "string" || !url.trim()) return;
            const resolved = window.RamjicartImageViewer
                ? window.RamjicartImageViewer.resolve(url)
                : url;
            if (!photos.includes(resolved)) photos.push(resolved);
        });
        activePhotos = photos.length ? photos : ["images/food-placeholder.svg"];
        showPhoto(0);

        currentDialog.querySelector(".product-detail-name").textContent = food.name || "";
        currentDialog.querySelector(".product-detail-restaurant").textContent =
            food.restaurantName || "";
        const category = food.category || food.categoryName
            || (food.veg === true ? "Veg" : food.veg === false ? "Non-veg" : "");
        const categoryElement = currentDialog.querySelector(".product-detail-category");
        categoryElement.textContent = category;
        categoryElement.hidden = !category;
        const description = currentDialog.querySelector(".product-detail-description");
        description.textContent = food.description || "";
        description.hidden = !food.description;

        const optionControls = renderOptions(
            food,
            currentDialog.querySelector(".product-detail-options")
        );
        const quantity = currentDialog.querySelector(".product-detail-quantity");
        quantity.value = "1";
        const weightedWithoutVariants = food.quantityUnit === "kg"
            && !(food.variants || []).length;
        quantity.min = weightedWithoutVariants ? "0.05" : "1";
        quantity.step = weightedWithoutVariants ? "0.01" : "1";
        quantity.max = "99";
        currentDialog.querySelector(".product-detail-quantity-label").firstChild.textContent =
            weightedWithoutVariants ? "Quantity (kg)" : "Quantity";
        const priceElement = currentDialog.querySelector(".product-detail-price");
        const updatePrice = function () {
            const selection = optionControls.selection();
            const variant = (food.variants || []).find(function (option) {
                return String(option.id) === String(selection.variantId);
            });
            const addonsPrice = (food.addons || []).filter(function (addon) {
                return selection.addonIds.includes(String(addon.id));
            }).reduce(function (total, addon) {
                return total + Number(addon.price || 0);
            }, 0);
            let unitPrice = Number(variant ? variant.price : food.price || 0) + addonsPrice;
            if (food.quantityUnit === "kg" && !(food.variants || []).length) {
                unitPrice *= Number(quantity.value || 0);
            }
            priceElement.textContent = "₹" + unitPrice.toFixed(2);
        };
        currentDialog.querySelector(".product-detail-options").onchange = updatePrice;
        quantity.oninput = updatePrice;
        updatePrice();

        const addButton = currentDialog.querySelector(".product-detail-add");
        const message = currentDialog.querySelector(".product-detail-message");
        const unavailable = food.available === false;
        const closed = food.restaurantOpen === false
            || food.restaurantAcceptingOrders === false;
        addButton.disabled = unavailable || closed;
        addButton.textContent = "Add to Cart";
        message.textContent = unavailable
            ? "This product is currently unavailable."
            : closed ? "This restaurant is currently closed." : "";
        addButton.onclick = async function () {
            if (!optionControls.hasRequiredVariant()) {
                message.textContent = "Choose an item variant first.";
                return;
            }
            const amount = Number(quantity.value);
            if (!Number.isFinite(amount) || amount <= 0 || amount > 99) {
                message.textContent = "Enter a valid quantity.";
                return;
            }
            addButton.disabled = true;
            addButton.textContent = "Adding...";
            message.textContent = "";
            try {
                const added = await addItem(optionControls.selection(), amount, addButton);
                if (added !== false) closeDialog();
                else {
                    throw new Error("Could not add this item to your cart.");
                }
            } catch (error) {
                message.textContent = error.message || "Could not add this item.";
                addButton.disabled = false;
                addButton.textContent = "Add to Cart";
            }
        };

        bodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        if (typeof currentDialog.showModal === "function") currentDialog.showModal();
        else currentDialog.setAttribute("open", "");
        window.history.pushState(
            Object.assign({}, window.history.state || {}, { ramjicartProductDetail: true }),
            "",
            window.location.href
        );
        historyEntry = true;
    }

    window.RamjicartProductDetail = Object.freeze({
        bind: bind,
        renderOptions: renderOptions
    });
})();
