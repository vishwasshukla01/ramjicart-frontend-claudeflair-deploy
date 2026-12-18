(function () {
    "use strict";

    function installLocationPicker() {
        const trigger = document.getElementById("homepageLocationButton");
        const isDiscoveryPage = Boolean(
            document.getElementById("shopsNearYou")
            || document.getElementById("restaurants")
        );
        if (!isDiscoveryPage) return;

        const styles = document.createElement("style");
        styles.textContent = [
            ".customer-location-dialog{width:min(520px,calc(100% - 24px));max-width:none;margin:auto;padding:0;border:0;border-radius:22px;background:#fff;color:#24172f;box-shadow:0 24px 80px #150b2960}",
            ".customer-location-dialog::backdrop{background:#160d25a8;backdrop-filter:blur(3px)}",
            ".customer-location-dialog form{position:relative;display:grid;gap:14px;margin:0;padding:26px;background:#fff;box-shadow:none}",
            ".customer-location-dialog h2{margin:0;color:#24172f;font-size:25px}",
            ".customer-location-dialog p{margin:0;color:#625b6b;line-height:1.45}",
            ".customer-location-dialog input{width:100%;min-height:48px;padding:12px 14px;border:1px solid #ded9e5;border-radius:12px;font:inherit}",
            ".customer-location-dialog button{min-height:48px;padding:12px 16px;border:0;border-radius:13px;font:inherit;font-weight:700;cursor:pointer}",
            ".customer-location-dialog [data-location-current]{background:linear-gradient(110deg,#ff6b35,#df3c79);color:#fff}",
            ".customer-location-dialog [data-location-save]{background:#321550;color:#fff}",
            ".customer-location-dialog [data-location-close]{position:absolute;top:14px;right:14px;width:38px;min-height:38px;padding:0;background:#f4eff7;color:#321550;font-size:22px}",
            ".customer-location-dialog [data-location-message]{min-height:20px;color:#b42318;font-size:14px}",
            "@media(max-width:600px){.customer-location-dialog{position:fixed;inset:auto 0 0;width:100%;max-width:none;margin:0;border-radius:22px 22px 0 0}.customer-location-dialog form{padding:24px 20px calc(24px + env(safe-area-inset-bottom))}}"
        ].join("");
        document.head.appendChild(styles);

        const dialog = document.createElement("dialog");
        dialog.id = "homepageLocationDialog";
        dialog.className = "customer-location-dialog";
        dialog.setAttribute("aria-labelledby", "customerLocationHeading");
        dialog.innerHTML = [
            "<form method=\"dialog\" data-location-form>",
            "<button type=\"button\" data-location-close aria-label=\"Close location picker\">×</button>",
            "<h2 id=\"customerLocationHeading\">Set your delivery location</h2>",
            "<p>Use your current location or choose an area or PIN to find nearby food.</p>",
            "<button type=\"button\" data-location-current>Use current location</button>",
            "<label for=\"customerLocationCity\">Area or city</label>",
            "<input id=\"customerLocationCity\" type=\"text\" maxlength=\"100\" placeholder=\"e.g. Lucknow\" autocomplete=\"address-level2\">",
            "<label for=\"customerLocationPincode\">PIN code (optional)</label>",
            "<input id=\"customerLocationPincode\" type=\"text\" inputmode=\"numeric\" maxlength=\"6\" placeholder=\"6-digit PIN code\" autocomplete=\"postal-code\">",
            "<p data-location-message role=\"status\" aria-live=\"polite\"></p>",
            "<button type=\"button\" data-location-save>Find nearby restaurants</button>",
            "</form>"
        ].join("");
        document.body.appendChild(dialog);

        const cityInput = dialog.querySelector("#customerLocationCity");
        const pincodeInput = dialog.querySelector("#customerLocationPincode");
        const message = dialog.querySelector("[data-location-message]");
        const currentButton = dialog.querySelector("[data-location-current]");
        const saveButton = dialog.querySelector("[data-location-save]");

        function setTriggerLabel(location) {
            if (!trigger || !location) return;
            const label = trigger.querySelector(".location-label");
            if (label) {
                label.textContent = location.label || location.city || location.pincode || "Location";
            }
            trigger.title = location.label || "Change delivery location";
        }

        function updatePageLocation(location) {
            setTriggerLabel(location);
            const label = document.getElementById("user-location");
            if (label) label.textContent = location.label || location.city || location.pincode || "";
        }

        function openPicker() {
            const saved = window.RamjicartLocation.get();
            cityInput.value = saved && saved.city || "";
            pincodeInput.value = saved && saved.pincode || "";
            message.textContent = "";
            if (!dialog.open) dialog.showModal();
        }

        function saveLocation(location) {
            const saved = window.RamjicartLocation.save(location);
            updatePageLocation(saved);
            dialog.close();
            document.dispatchEvent(new CustomEvent("ramjicart:location-changed", {
                detail: saved
            }));
        }

        if (trigger) {
            trigger.hidden = false;
            trigger.addEventListener("click", openPicker);
        }
        dialog.querySelector("[data-location-close]").addEventListener("click", function () {
            dialog.close();
        });
        saveButton.addEventListener("click", function () {
            const city = cityInput.value.trim();
            const pincode = pincodeInput.value.trim();
            if (pincode && !/^\d{6}$/.test(pincode)) {
                message.textContent = "Enter a valid 6-digit PIN code.";
                return;
            }
            if (!city && !pincode) {
                message.textContent = "Enter an area or PIN code, or use your current location.";
                return;
            }
            try {
                saveLocation({
                    label: city || pincode,
                    city: city,
                    pincode: pincode,
                    lat: null,
                    lng: null
                });
            } catch (error) {
                message.textContent = error.message || "Location could not be saved.";
            }
        });
        currentButton.addEventListener("click", async function () {
            currentButton.disabled = true;
            message.textContent = "Requesting device location...";
            try {
                if (!window.RamjicartMaps) {
                    throw new Error("Current location is unavailable. Enter an area or PIN instead.");
                }
                const position = await window.RamjicartMaps.getCurrentPosition({
                    enableHighAccuracy: true,
                    timeout: 15000,
                    maximumAge: 30000
                });
                const latitude = position.coords.latitude;
                const longitude = position.coords.longitude;
                let address = {};
                if (window.RamjicartMaps.reverseGeocode) {
                    try {
                        address = await window.RamjicartMaps.reverseGeocode(latitude, longitude);
                    } catch (error) {
                        console.warn("Current location label could not be resolved.", error);
                    }
                }
                saveLocation({
                    lat: latitude,
                    lng: longitude,
                    label: address.label || "Current location",
                    city: address.city || "",
                    pincode: address.pincode || ""
                });
            } catch (error) {
                message.textContent = error && error.code === 1
                    ? "Location permission denied. Choose an area or PIN below."
                    : error.message || "Could not read device location. Choose an area or PIN below.";
            } finally {
                currentButton.disabled = false;
            }
        });

        document.addEventListener("ramjicart:location-changed", function (event) {
            updatePageLocation(event.detail || window.RamjicartLocation.get());
        });

        const savedLocation = window.RamjicartLocation.get();
        const savedLatitude = savedLocation && (
            savedLocation.latitude !== undefined ? savedLocation.latitude : savedLocation.lat
        );
        const savedLongitude = savedLocation && (
            savedLocation.longitude !== undefined ? savedLocation.longitude : savedLocation.lng
        );
        const hasSavedCoordinates = savedLatitude !== null && savedLatitude !== undefined
            && savedLatitude !== "" && savedLongitude !== null
            && savedLongitude !== undefined && savedLongitude !== ""
            && Number.isFinite(Number(savedLatitude)) && Number.isFinite(Number(savedLongitude));
        if (savedLocation && (savedLocation.city || savedLocation.pincode || hasSavedCoordinates)) {
            updatePageLocation(savedLocation);
        } else {
            if (document.getElementById("shopsNearYouMessage")) {
                document.getElementById("shopsNearYouMessage").textContent = "Location chuniye";
            }
            const restaurantMessage = document.getElementById("restaurant-message");
            if (restaurantMessage) restaurantMessage.textContent = "Location chuniye";
            if (document.body.id !== "fresh") dialog.showModal();
            else if (trigger?.querySelector(".location-label")) trigger.querySelector(".location-label").textContent = "Set location";
        }

        window.RamjicartCustomerLocation = Object.freeze({
            open: openPicker,
            get: function () { return window.RamjicartLocation.get(); }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", installLocationPicker, { once: true });
    } else {
        installLocationPicker();
    }
})();
