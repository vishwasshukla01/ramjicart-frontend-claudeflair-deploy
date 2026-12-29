(() => {
    "use strict";
    const api = window.RamjicartAPI;
    if (!api || !api.signedIn()) return;
    const clientKey = "ramjicart.push.device";
    const bell = document.createElement("button");
    bell.type = "button";
    bell.className = "rc-alert-bell";
    bell.setAttribute("aria-label", "Notifications");
    bell.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 3 4 0"/></svg><b hidden></b>';
    const anchor = document.querySelector(".hero-search, #notificationBtn, #deliveryLogoutButton, #orderHeading");
    if (!anchor) return;
    if (anchor.matches(".hero-search")) anchor.append(bell);
    else anchor.before(bell);

    const dialog = document.createElement("dialog");
    dialog.className = "rc-alerts";
    dialog.setAttribute("aria-label", "Notifications");
    dialog.innerHTML = `<div><strong>Notifications</strong><button type="button" data-close aria-label="Close">×</button></div>
        <button type="button" data-push hidden style="width:100%;margin-top:12px;min-height:46px"></button>
        <button type="button" data-repair hidden>Reconnect alerts</button>
        <button type="button" data-preview hidden style="margin-top:8px">Show test notification</button>
        <p data-device-result role="status" aria-live="polite" style="font:500 14px/1.45 system-ui;color:#165239;margin:8px 0;overflow-wrap:anywhere"></p>
        <button type="button" data-read>Mark all as read</button>
        <p role="status"></p><ol></ol><button type="button" data-more hidden>Older notifications</button>
        <hr>
        <form hidden><label>Get promotional offers · City<input maxlength="100" required placeholder="Your city"></label><label>PIN (optional)<input name="pin" pattern="[1-9][0-9]{5}" maxlength="6" inputmode="numeric"></label><button>Save offers</button><button type="button" data-stop>Unsubscribe</button></form>`;
    document.body.append(dialog);
    const find = selector => dialog.querySelector(selector);
    const status = find('p[role="status"]:not([data-device-result])');
    const feedback = find('[data-device-result]');
    const list = find("ol");
    const push = find("[data-push]");
    const preview = find("[data-preview]");
    const repair = find("[data-repair]");
    let reconnect = false;
    function displayDevice(enabled) {
        preview.hidden = repair.hidden = !enabled;
        push.textContent = enabled ? "Turn off device alerts" : reconnect ? "Reconnect alerts" : "Enable device alerts";
    }
    async function inspectDevice(available, seq) {
        const supported = window.isSecureContext && window.Notification && navigator.serviceWorker && window.PushManager;
        const saved = localStorage.getItem(clientKey);
        push.hidden = !available && !saved;
        if (push.hidden || busy) return;
        if (!supported && !saved) {
            push.hidden = true;
            feedback.textContent = "For phone alerts, open in Chrome on Android or add to Home Screen on iPhone and open the installed app.";
            return;
        }
        let active = false;
        if (saved && supported && Notification.permission === "granted") {
            try {
                const reg = await waitForDevice(navigator.serviceWorker.getRegistration("/"), "Browser check", 5000);
                active = !!(reg && await waitForDevice(reg.pushManager.getSubscription(), "Push check", 5000));
            } catch { /* Allow a manual reconnect when the browser cannot confirm the subscription. */ }
        }
        if (seq !== requestId || busy || saved !== localStorage.getItem(clientKey)) return;
        reconnect = !!saved && !active && !!supported && available;
        displayDevice(!!saved && !reconnect);
        preview.hidden = !active;
        repair.hidden = !active || !available;
        if (reconnect) feedback.textContent = "This browser needs to reconnect. Allow notifications in site settings, then tap Reconnect alerts.";
    }
    let latest = 0, cursor = 0, requestId = 0;
    async function request(path, body) {
        const result = await api.fetch(path, body ? {
            method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body)
        } : {cache:"no-store"});
        if (!result.ok) throw new Error("Notifications unavailable (HTTP " + result.status + "). Please try again.");
        return result.json();
    }
    function action(fn) {
        return async event => {
            event?.preventDefault();
            const button = event?.currentTarget;
            if (button) button.disabled = true;
            try { await fn(); }
            catch (error) { status.textContent = error.message; }
            finally { if (button) button.disabled = false; }
        };
    }
    async function refresh(body, older=false, summary=false) {
        const seq = ++requestId;
        const query = summary ? "?summary=1" : older ? "?before=" + cursor : "";
        const data = await request("/api/notifications" + query, body);
        if (seq !== requestId || !api.signedIn()) return;
        bell.lastElementChild.hidden = !data.unread;
        bell.lastElementChild.textContent = data.unread > 99 ? "99+" : data.unread;
        if (summary || !Array.isArray(data.items)) return;
        if (!older) {
            latest = data.items[0]?.id || 0;
            updates.hidden = true;
            list.replaceChildren();
        }
        for (const item of data.items) {
            const li = document.createElement("li");
            li.classList.toggle("unread", !item.read_at);
            const date = document.createElement("time");
            date.textContent = new Date(item.created).toLocaleString("en-IN");
            if (item.campaign__title) {
                const open = document.createElement("button");
                open.textContent = item.campaign__title + " →";
                open.onclick = action(() => openOffer(item.id));
                li.append(open);
                if (item.campaign__image?.startsWith("https://")) {
                    const image = new Image();
                    image.alt = "";
                    image.loading = "lazy";
                    image.referrerPolicy = "no-referrer";
                    image.src = item.campaign__image;
                    li.append(image);
                }
            }
            li.append(item.message, date);
            list.append(li);
            cursor = item.id;
        }
        status.textContent = list.children.length ? "" : "You’re all caught up.";
        find("[data-more]").hidden = !data.more;
        find("[data-read]").hidden = !data.unread;
        find("form").hidden = !data.canSubscribe;
        if (document.activeElement !== find("input")) find("input").value = data.city || "";
        if (document.activeElement !== find("[name=pin]")) find("[name=pin]").value = data.pin || "";
        find("[data-stop]").hidden = !data.city;
        await inspectDevice(data.push, seq);
    }
    const updates = document.createElement("button");
    updates.type = "button";
    updates.textContent = "View new updates";
    updates.hidden = true;
    status.after(updates);
    updates.onclick = action(() => refresh());
    const seenKey = clientKey + ".asked";
    let invite, busy = false;
    function dismissInvite() {
        invite?.remove();
        try { sessionStorage.setItem(seenKey, "yes"); } catch {}
    }
    async function offerAlerts() {
        if (!anchor.matches(".hero-search") || !("Notification" in window)
            || !navigator.serviceWorker || !window.PushManager || location.hash === "#notifications") return;
        try {
            if (sessionStorage.getItem(seenKey) || localStorage.getItem(clientKey)) return;
            const config = await request("/api/config/public");
            if (!config.pushKey || !config.firebase || !api.signedIn() ||
                localStorage.getItem(clientKey) || sessionStorage.getItem(seenKey)) return;
            invite = document.createElement("section");
            invite.className = "rc-invite";
            invite.setAttribute("aria-label", "Order alerts");
            invite.innerHTML = '<strong>Get order updates on this phone?</strong><p role="status">Know when your order is accepted, ready or on the way.</p><div><button type="button">Enable alerts</button><button type="button">Not now</button></div>';
            const [yes, later] = invite.querySelectorAll("button");
            const note = invite.querySelector("p");
            function blocked() {
                note.textContent = "Notifications are blocked. In your browser’s site settings, allow notifications for Ramjicart, then use the bell.";
                yes.hidden = true;
                later.textContent = "Got it";
            }
            if (Notification.permission === "denied") blocked();
            later.onclick = dismissInvite;
            yes.onclick = async () => {
                yes.disabled = true;
                note.textContent = "Enabling order alerts…";
                try { await togglePush(true); }
                catch (error) {
                    if (Notification.permission === "denied") blocked();
                    else note.textContent = error.message || "Please try again.";
                } finally { yes.disabled = false; }
            };
            anchor.after(invite);
            sessionStorage.setItem(seenKey,"yes");
        } catch { /* The inbox remains available when configuration is offline. */ }
    }
    async function togglePush(enableOnly = false, force = false) {
        if (busy) return;
        let step = "Device alerts";
        const report = (message, failed = false) => {
            if (!failed) step = message.replace(/…$/, "");
            feedback.style.color = failed ? "#a52316" : "#165239";
            feedback.textContent = message;
            if (invite?.isConnected) invite.querySelector("p").textContent = message;
        };
        push.disabled = repair.disabled = preview.disabled = true;
        push.setAttribute("aria-busy","true");
        report("Checking notification settings…");
        busy = true;
        try {
            await changeDevice(enableOnly, report, force || reconnect);
            const enabled = Boolean(localStorage.getItem(clientKey));
            reconnect = false;
            displayDevice(enabled);
            report(enabled ? "Device alerts enabled. New order updates will appear on this phone." : "Device alerts turned off.");
        } catch (error) {
            const message = window.Notification?.permission === "denied"
                ? "Notifications blocked. In Chrome, tap the icon next to the address → Permissions → Notifications → Allow. Also check your phone’s Chrome notification settings."
                : (error.name === "AbortError" || error.code === 20) ? "Browser interrupted push setup. Check your connection, close other Ramjicart tabs and retry in Chrome or the installed app."
                : step + " — " + (error.code ? (error.name || "Error") + " (" + error.code + "). " : "")
                    + (error.message || "Please try again.");
            report(message,true);
            if (enableOnly) throw new Error(message);
        } finally {
            busy = false;
            push.disabled = repair.disabled = preview.disabled = false;
            push.removeAttribute("aria-busy");
        }
    }
    async function waitForDevice(promise, label, ms = 18000) {
        let timer;
        try {
            return await Promise.race([promise,new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error(label + " timed out. Check your connection and retry.")), ms);
            })]);
        } finally { clearTimeout(timer); }
    }
    async function changeDevice(enableOnly, report, force) {
        const old = localStorage.getItem(clientKey);
        if (old && enableOnly) { dismissInvite(); return; }
        if (old && !force) {
            await request("/api/notifications/device", {action:"remove", token:old});
            localStorage.removeItem(clientKey);
        } else {
            if (Notification.permission !== "granted" && await waitForDevice(Notification.requestPermission(), "Permission request", 45000) !== "granted") {
                throw new Error("Allow notifications in browser settings to receive device alerts.");
            }
            report("Connecting to notification service…");
            const config = await request("/api/config/public");
            if (!config.pushKey || !config.firebase) throw new Error("Device alerts are not configured.");
            const version = /^\d+\.\d+\.\d+$/.test(config.firebaseSdkVersion) ? config.firebaseSdkVersion : "12.6.0";
            const base = "https://www.gstatic.com/firebasejs/" + version + "/";
            const [sdk, messaging] = await waitForDevice(Promise.all([import(base+"firebase-app.js"), import(base+"firebase-messaging.js")]), "Firebase loading");
            if (!await waitForDevice(messaging.isSupported(), "Browser check")) throw new Error("This browser does not support push.");
            const app = sdk.getApps().find(x=>x.name==="alerts") || sdk.initializeApp(config.firebase,"alerts");
            report("Starting browser service worker…");
            await waitForDevice(navigator.serviceWorker.register("/sw.js"), "Service worker");
            const worker = await waitForDevice(navigator.serviceWorker.ready, "Service worker activation");
            report("Registering this browser with Firebase…");
            const client = messaging.getMessaging(app);
            const registerToken = () => waitForDevice(messaging.getToken(client, {
                vapidKey:config.pushKey, serviceWorkerRegistration:worker
            }), "Firebase registration", 30000);
            let token;
            try {
                token = await registerToken();
            } catch (error) {
                if ((error.name !== "AbortError" && error.code !== 20) || Notification.permission !== "granted") throw error;
                report("Chrome interrupted registration. Retrying once…");
                await new Promise(resolve => setTimeout(resolve, 1800));
                if (!api.signedIn() || Notification.permission !== "granted") throw error;
                report("Firebase registration retry…");
                token = await registerToken();
            }
            if (!token) throw new Error("No device token received. Please retry.");
            report("Saving this device on Ramjicart…");
            if (!api.signedIn() || Notification.permission !== "granted") throw new Error("Reopen your account and check notification permission.");
            await request("/api/notifications/device", {action:"enable", token});
            localStorage.setItem(clientKey, token);
            if (old && old !== token) await request("/api/notifications/device", {action:"remove", token:old}).catch(() => {
                status.textContent = "Previous device registration could not be removed.";
            });
        }
        dismissInvite();

    }
    // Older mobile WebViews may expose a dialog without a working showModal.
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#15241d82;display:grid;place-items:center;padding:10px";
    function closeInbox() {
        if (overlay.isConnected) {
            dialog.removeAttribute("open");
            dialog.style.display = "none";
            overlay.remove();
        } else if (dialog.open) dialog.close();
        bell.focus();
    }
    overlay.onclick = event => { if (event.target === overlay) closeInbox(); };
    overlay.onkeydown = event => { if (event.key === "Escape") closeInbox(); };
    if (typeof dialog.showModal !== "function") dialog.style.display = "none";
    bell.onclick = action(() => {
        if (!overlay.contains(dialog) && typeof dialog.showModal === "function" && !dialog.open) {
            try { dialog.showModal(); } catch { /* Use the overlay below. */ }
        }
        if (overlay.contains(dialog) || !dialog.open || !dialog.getClientRects().length) {
            overlay.append(dialog);
            document.body.append(overlay);
            dialog.setAttribute("open", "");
            dialog.setAttribute("role", "dialog");
            dialog.setAttribute("aria-modal", "true");
            dialog.style.cssText = "display:block;position:relative;inset:auto;max-height:80vh;overflow:auto";
            find("[data-close]").focus();
        }
        dialog.scrollTop = 0;
        status.textContent = "Loading notifications…";
        return refresh();
    });
    find("[data-close]").onclick = closeInbox;
    find("[data-more]").onclick = action(() => refresh(null,true));
    find("[data-read]").onclick = action(() => refresh({action:"read",through:latest}));
    async function openOffer(id) {
        const {link} = await request("/api/notifications", {action:"click", id});
        const target = new URL(link, location.origin);
        if (target.origin === location.origin) location.assign(target.href);
    }
    find("form").onsubmit = action(async () => {
        const city = find("input").value.trim();
        if (!city) throw Error("Enter your city.");
        await refresh({action:"offers", city, pin:find("[name=pin]").value});
        status.textContent = "Offers saved. Enable device alerts for push notifications.";
    });
    find("[data-stop]").onclick = action(async () => {
        await refresh({action:"offers", city:""});
        status.textContent = "Promotional offers turned off.";
    });
    const offer = /^#offer-([0-9]+)$/.exec(location.hash);
    if (offer) {
        history.replaceState(null, "", location.pathname + location.search);
        openOffer(Number(offer[1])).catch(() => bell.click());
    }
    preview.onclick = async () => {
        preview.disabled = true;
        try {
            const worker = await waitForDevice(navigator.serviceWorker.ready, "Service worker");
            await worker.showNotification("Ramjicart", {
                body: "Test notification: Order accepted by the restaurant.",
                icon: "/images/ramjicart-app-192.png",
                tag: "ramjicart-preview",
                data: {ramjicart:"inbox"}
            });
            feedback.style.color = "#165239";
            feedback.textContent = "Check your notification tray. This phone preview does not test server delivery.";
        } catch {
            feedback.style.color = "#a52316";
            feedback.textContent = "Preview failed. Check Chrome and phone notification permissions.";
        } finally { preview.disabled = false; }
    };
    repair.onclick = () => togglePush(false, true);
    push.onclick = () => togglePush(false);
    // Coalesce push bursts and avoid polling on rapid tab switches.
    let checking = false;
    let pendingPush = false;
    let lastCheck = -Infinity;
    async function sync(fromPush = false) {
        if (document.hidden || overlay.isConnected || dialog.open || !api.signedIn() || navigator.onLine === false) return;
        if (checking) {
            if (fromPush) pendingPush = true;
            return;
        }
        if (!fromPush && performance.now() - lastCheck < 15000) return;
        checking = true;
        try {
            await refresh(null, false, true);
            lastCheck = performance.now();
        } catch (error) {
            status.textContent = error.message;
        } finally {
            checking = false;
            if (pendingPush) {
                pendingPush = false;
                sync(true);
            }
        }
    }
    document.addEventListener("visibilitychange", () => sync());
    window.addEventListener("online", () => sync(true));
    window.addEventListener("storage",event=>{
        if (event.key === api.sessionKey && !event.newValue) {
            requestId++;
            closeInbox();
            list.replaceChildren();
            invite?.remove();
            bell.hidden = true;
        }
    });
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message",event=>{
        if (event.data?.ramjicart !== "inbox") return;
        if (event.data.open) {
            if (!dialog.open) bell.click();
            else dialog.scrollTop = 0;
        } else if (dialog.open && !document.hidden) {
            status.textContent = "New updates available.";
            updates.hidden = false;
        } else sync(true);
    });
    if (location.hash === "#notifications") bell.click();
    offerAlerts();
    setInterval(sync,90000);
    sync();
})();