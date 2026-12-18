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
        <button type="button" data-read>Mark all as read</button>
        <p role="status"></p><ol></ol><button type="button" data-more hidden>Older notifications</button>
        <hr><button type="button" data-push hidden></button>
        <form hidden><label>City for optional offers<input maxlength="100" placeholder="Leave empty to unsubscribe"></label><button>Save</button></form>`;
    document.body.append(dialog);
    const find = selector => dialog.querySelector(selector);
    const status = find('[role="status"]');
    const list = find("ol");
    const push = find("[data-push]");
    let latest = 0, cursor = 0, requestId = 0;
    async function request(path, body) {
        const result = await api.fetch(path, body ? {
            method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body)
        } : {cache:"no-store"});
        if (!result.ok) throw new Error("Notifications unavailable. Please try again.");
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
            list.replaceChildren();
        }
        for (const item of data.items) {
            const li = document.createElement("li");
            li.classList.toggle("unread", !item.read_at);
            const date = document.createElement("time");
            date.textContent = new Date(item.created).toLocaleString("en-IN");
            li.append(item.message, date);
            list.append(li);
            cursor = item.id;
        }
        status.textContent = list.children.length ? "" : "You’re all caught up.";
        find("[data-more]").hidden = !data.more;
        find("[data-read]").hidden = !data.unread;
        find("form").hidden = !data.canSubscribe;
        if (document.activeElement !== find("input")) find("input").value = data.city || "";
        const subscribed = localStorage.getItem(clientKey);
        push.hidden = (!data.push && !subscribed) || !("Notification" in window && "serviceWorker" in navigator);
        push.textContent = subscribed ? "Turn off device alerts" : "Enable device alerts";
    }
    async function togglePush() {
        const old = localStorage.getItem(clientKey);
        if (old) {
            await request("/api/notifications/device", {action:"remove", token:old});
            localStorage.removeItem(clientKey);
        } else {
            if (await Notification.requestPermission() !== "granted") {
                throw new Error("Allow notifications in browser settings to receive device alerts.");
            }
            const config = await request("/api/config/public");
            if (!config.pushKey || !config.firebase) throw new Error("Device alerts are not configured.");
            const base = "https://www.gstatic.com/firebasejs/12.6.0/";
            const [sdk, messaging] = await Promise.all([import(base+"firebase-app.js"), import(base+"firebase-messaging.js")]);
            if (!await messaging.isSupported()) throw new Error("This browser does not support push.");
            const app = sdk.getApps().find(x=>x.name==="alerts") || sdk.initializeApp(config.firebase,"alerts");
            const worker = await navigator.serviceWorker.register("/sw.js");
            await navigator.serviceWorker.ready;
            const token = await messaging.getToken(messaging.getMessaging(app), {
                vapidKey:config.pushKey, serviceWorkerRegistration:worker
            });
            await request("/api/notifications/device", {action:"enable", token});
            localStorage.setItem(clientKey, token);
        }
        await refresh();
    }
    bell.onclick = action(() => { dialog.showModal(); return refresh(); });
    find("[data-close]").onclick = () => dialog.close();
    find("[data-more]").onclick = action(() => refresh(null,true));
    find("[data-read]").onclick = action(() => refresh({action:"read",through:latest}));
    find("form").onsubmit = action(() => refresh({action:"offers",city:find("input").value}));
    push.onclick = action(togglePush);
    const sync = action(() => {
        if (!document.hidden && !dialog.open && api.signedIn()) return refresh(null, false, true);
    });
    document.addEventListener("visibilitychange",sync);
    window.addEventListener("storage",event=>{
        if (event.key === api.sessionKey && !event.newValue) {
            requestId++;
            dialog.close();
            list.replaceChildren();
            bell.hidden = true;
        }
    });
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message",event=>{
        if (event.data?.ramjicart === "inbox") sync();
    });
    if (location.hash === "#notifications") bell.click();
    setInterval(sync,90000);
    sync();
})();