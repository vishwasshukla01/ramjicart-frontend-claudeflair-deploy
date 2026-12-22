(() => {
    "use strict";
    const seller = new URLSearchParams(location.search).get("shop") === "1";
    const endpoint = seller ? "/api/restaurant/daily" : "/api/customer/daily";
    const content = document.getElementById("content");
    const notice = document.getElementById("notice");
    const slots = {morning:"Morning · 6–9 AM", evening:"Evening · 5–8 PM"};
    const escape = value => String(value).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
    const money = value => "₹" + Number(value).toFixed(2);
    const after = (day, count) => new Date(Date.parse(day) + 86400000 * count).toISOString().slice(0,10);
    let pin = "", board, busy = false;
    if (seller) {
        document.getElementById("back").href = "resturenthomepage.html";
        document.getElementById("label").textContent = "SHOP • SELF DELIVERY";
        document.getElementById("intro").textContent = "Pack today’s orders, collect payment and verify handover. Refresh before each round.";
    }
    function choices(values) {
        return values.map(v => `<option value="${escape(v)}">${slots[v] || escape(v)}</option>`).join("");
    }
    function items(list) {
        return list.map(f => `<option value="${f.id}">${escape(f.name)} · ${money(f.price)}</option>`).join("");
    }
    function heading(p) {
        const src = /^(https:\/\/|\/(?!\/))/.test(p.image) ? p.image : "images/food-placeholder.svg";
        return `<div class="row"><img class="thumb" loading="lazy" src="${escape(src)}" alt="">
            <div><h3>${escape(p.name)}</h3>${escape(p.shop)}</div></div>
            <p>${money(p.price)} + ${money(p.fee)} delivery per visit</p>`;
    }
    function planCard(p) {
        if (seller) return `<article>${heading(p)}<b>${p.enabled ? p.slots.map(s=>slots[s]).join(" / ") : "New signups closed"}</b>
            ${p.enabled ? `<button data-close="${p.id}">Stop new signups</button>` : ""}</article>`;
        const first = after(board.today,1);
        return `<article>${heading(p)}
            <details><summary>Choose plan</summary>
            <form data-action="subscribe" data-plan="${p.plan}">
            <div class="row"><label>Deliveries<select name="days">${choices([7,15,30])}</select></label>
            <label>Time (IST)<select name="slot">${choices(p.slots)}</select></label></div>
            <label>Start date<input type="date" name="start" min="${first}" max="${after(board.today,30)}" value="${first}" required></label>
            <label>Mobile<input type="tel" name="phone" pattern="[6-9][0-9]{9}" maxlength="10" required></label>
            <label>Delivery address · ${escape(pin)}<input name="address" minlength="8" maxlength="300" placeholder="House, street, locality" required></label>
            <output></output><p>Delivery fees included. Extras are payable at handover. No auto-renewal.</p>
            <label><input name="terms" type="checkbox" required> I agree to the 10% advance. It is non-refundable on voluntary cancellation where permitted by law. Duplicate charges and undelivered service can be reviewed. <a href="/contact.html" target="_blank" rel="noopener">Contact support</a></label>
            <button class="primary">Pay 10% & subscribe</button></form></details></article>`;
    }
    function button(action, text, cls="") {
        return `<button type="button" class="${cls}" data-do="${action}">${text}</button>`;
    }
    function controls(r) {
        if (seller) {
            if (r.state === "active") return r.day === board.today ? button("pack","Start packing","primary") : "";
            return (r.state === "packing" ? button("dispatch","Out for delivery","primary") :
                `<form data-action="paid"><label>Handover code<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><button class="primary">Confirm cash received & delivered</button></form>`)
                + button("missed","Returned undelivered","danger");
        }
        if (r.locked && r.state === "out") return button("new_code","Reset handover code");
        if (r.state !== "active") return `<p>Changes closed. Share only after receiving your pack.</p><strong>Handover code · ${escape(r.code)}</strong>`;
        const available = board.items.filter(f=>f.shopId===r.shopId);
        return `${r.paused ? button("resume","Resume early") : `
        <details><summary>Pause for a trip</summary><form data-action="pause">
        <label>Restart on<input type="date" name="until" min="${after(r.day,1)}" max="${after(r.day,90)}" required></label>
        <button>Pause until return</button></form></details>${button("skip","Skip next delivery")}`}
        ${available.length ? `<details><summary>${r.extra.name ? "Replace extra" : "Add to next delivery"}</summary>
        <form data-action="extra"><label>One extra pack type<select name="food">${items(available)}</select></label>
        <label>Quantity<select name="qty">${choices([1,2,3,4,5])}</select></label>
        <button class="primary">Save for ${r.day}</button></form></details>` : ""}
        ${r.extra.name ? button("remove","Remove extra") : ""}
        ${button("cancel","End plan","danger")}`;
    }
    function subscription(r) {
        if (r.state==="pending" || r.state==="review") return `<article data-id="${r.id}"><h3>${escape(r.title)} · #${r.id}</h3>${escape(r.shop)} · ${r.days} deliveries · ${r.day}<p>Advance ${money(r.advance)}</p>${r.state==="review" ? "Payment under review. Contact support before paying again." : `<p>Not active yet. If charged, check status first.</p>${button("verify","Check payment")}${button("pay","Continue payment","primary")}${button("abandon","Discard unpaid plan")}`}</article>`;
        return `<article data-id="${r.id}"><h3>${escape(r.title)} · #${r.id}</h3>
        ${seller ? `<p>${escape(r.address)}, ${escape(r.pin)} · ${escape(r.phone)}</p>` : escape(r.shop)}
        <div class="tag">${r.paused ? "Paused until" : r.state === "active" ? "Next" : r.state === "out" ? "Out for delivery" : "Packing"} · ${r.day}<br>${slots[r.slot]}</div>
        <progress value="${r.delivered}" max="${r.days}"></progress>
        ${r.delivered} delivered · ${r.days-r.delivered} left
        <p>${r.extra.name ? `+ ${r.extra.qty} × ${escape(r.extra.name)} · ${money(r.extra.amount)}<br>` : ""}
        Delivery fee ${money(r.fee)} · Advance applied −${money(r.credit)}<br><b>${money(r.total)} due at handover</b></p>${controls(r)}</article>`;
    }
    function render() {
        const sub = board.subscriptions;
        const editor = seller ? `<h2>Publish a plan</h2><div class="panel">PIN codes · ${escape(board.pins.join(", "))}
        <p>Use a fixed-price menu item for each pack or combo. Its photo and daily price come from your menu. Updating a plan affects new signups only.</p>
        ${board.items.length ? `<form data-action="publish"><label>Product<select name="food">${items(board.items)}</select></label>
        <div class="row"><label>Delivery fee per visit<input type="number" name="fee" min="0" max="9999" value="0" step=".01" required></label>
        <label>Time<select name="slot">${choices(["morning","evening","Both"])}</select></label></div>
        <button class="primary">Publish / update plan</button></form>` : "Add an available pack without variants first."}</div>` :
        `<form data-action="find" class="row panel"><label>Delivery PIN code<input name="pin" value="${escape(pin)}" pattern="[1-9][0-9]{5}" inputmode="numeric" maxlength="6" required></label>
        <button class="primary">Find plans</button></form>`;
        content.innerHTML = `<h2>${seller ? "Delivery queue" : "My subscriptions"}</h2>
        <p>${seller ? "Packing opens two hours before each slot. Return undelivered packs to stock only after checking them." :
        "Pause, skip or change extras before packing. Moving a delivery clears its extra. Missed days do not use up your plan."}</p>
        <div class="grid">${sub.map(subscription).join("") || "<p>No active plans.</p>"}</div>
        ${editor}<h2>${seller ? "Your plans" : "Weekly & monthly plans"}</h2>
        <div class="grid">${board.plans.map(planCard).join("") || (pin ? "No plans for this PIN yet." : seller ? "No plans published." : "Enter your PIN above to see local plans.")}</div>`;
        for (const form of content.querySelectorAll("form[data-plan]")) updateTotal(form);
    }
    function updateTotal(form) {
        const p = board.plans.find(p=>p.plan===Number(form.dataset.plan));
        const days = Number(form.elements.days.value);
        const total = (Math.round(Number(p.price)*100)+Math.round(Number(p.fee)*100))*days;
        const advance = Math.round(total/10);
        const low = Math.floor((total-advance)/days);
        const high = Math.ceil((total-advance)/days);
        form.dataset.advance = (advance/100).toFixed(2);
        form.querySelector("output").textContent = "Plan total "+money(total/100)+"\nPay now (10%) "+money(advance/100)+"\nPer delivery "+money(low/100)+(high===low?"":" – "+money(high/100));
    }
    async function checkout(result) {
        if (!window.Cashfree) await new Promise((resolve,reject)=>{
            const script=document.createElement("script");
            const fail=()=>reject(Error("Cashfree unavailable. Refresh and check payment status."));
            const timer=setTimeout(fail,20000);
            script.src="https://sdk.cashfree.com/js/v3/cashfree.js";
            script.onload=()=>{clearTimeout(timer);resolve()};
            script.onerror=()=>{clearTimeout(timer);fail()};
            document.head.appendChild(script);
        });
        const cf=window.Cashfree({mode:result.cashfreeMode});
        const outcome=await cf.checkout({paymentSessionId:result.paymentSessionId,redirectTarget:"_self"});
        if (outcome?.error) throw Error("Refresh and check payment before trying again.");
    }
    async function request(data) {
        const response = await fetch(endpoint+(pin && !data ? "?pin="+encodeURIComponent(pin) : ""),
            data ? {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)} : undefined);
        const json = await response.json();
        if (!response.ok) throw Error(json.detail || json.message || "Unable to load plans. Sign in and retry.");
        return json;
    }
    async function run(data) {
        if (busy) return;
        busy = true;
        content.inert = true;
        notice.textContent = "Please wait…";
        let saved = false;
        try {
            const result = data ? await request(data) : null;
            if (result?.paymentSessionId) { await checkout(result); return; }
            saved = Boolean(data);
            board = await request();
            render();
            notice.textContent = result?.status ? "Plan status: "+result.status : saved ? "Saved. Your delivery list is up to date." : "";
        } catch (err) {
            notice.textContent = saved ? "Saved. Refresh to see the latest details." : err.message;
        } finally {
            busy = false;
            content.inert = false;
            notice.scrollIntoView({block:"nearest"});
        }
    }
    function submit(node, action, data={}) {
        const card = node.closest("[data-id]");
        if (card) {
            const row = board.subscriptions.find(r=>r.id===Number(card.dataset.id));
            Object.assign(data,{id:row.id, revision:row.revision, day:row.day});
        }
        if (action==="subscribe") {
            const p = board.plans.find(p=>p.plan===Number(node.dataset.plan));
            Object.assign(data,{plan:p.plan,price:p.price,fee:p.fee,title:p.name,pin});
            updateTotal(node);
            data.advance=node.dataset.advance;
            data.terms=node.elements.terms.checked;
            if (!data.terms || !confirm("Pay "+money(data.advance)+" online for "+data.days+" deliveries?")) return;
        }
        if (action==="abandon" && !confirm("Discard only if you have NOT paid. If charged, check payment status instead.")) return;
        if (action==="cancel" && !confirm("End plan? Advance is non-refundable for voluntary cancellation where permitted. Contact support for service issues.")) return;
        if (action==="extra") {
            const f = board.items.find(f=>f.id===Number(data.food));
            data.price=f.price;
            if (!confirm("Add "+money(Number(f.price)*data.qty)+" to this delivery only?")) return;
        }
        if (action==="publish") data.slots=data.slot==="Both"?Object.keys(slots):[data.slot];
        if (["pause","resume","skip","missed","disable","pack","paid"].includes(action) &&
            !confirm("Confirm — "+(node.querySelector("button") || node).textContent.trim()+"?")) return;
        run({...data,action});
    }
    content.addEventListener("change", e=>{
        if (e.target.form?.dataset.plan) updateTotal(e.target.form);
    });
    content.addEventListener("submit", e=>{
        e.preventDefault();
        const data=Object.fromEntries(new FormData(e.target));
        const action=e.target.dataset.action;
        if (action==="find") { pin=data.pin; run(); }
        else submit(e.target,action,data);
    });
    content.addEventListener("click", e=>{
        const b=e.target;
        if (b.dataset.do) submit(b,b.dataset.do);
        if (b.dataset.close) submit(b,"disable",{food:b.dataset.close});
    });
    const verify = new URLSearchParams(location.search).get("verify");
    if (!seller && /^[0-9]+$/.test(verify || "")) run({action:"verify",id:Number(verify)});
    else run();
})();
