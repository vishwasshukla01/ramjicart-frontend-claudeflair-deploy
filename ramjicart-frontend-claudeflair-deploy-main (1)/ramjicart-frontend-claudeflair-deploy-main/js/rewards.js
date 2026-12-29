(() => {
    const el = id => document.getElementById(id);
    const ref = new URLSearchParams(location.search).get("ref");
    if (/^[a-f0-9]{12}$/i.test(ref || "")) {
        sessionStorage.setItem("invite", ref);
        history.replaceState(null, "", location.pathname);
    }
    el("guest").onclick = () => sessionStorage.setItem("returnRewards","1");
    const node = (tag,text) => {
        const element = document.createElement(tag);
        element.textContent = text;
        return element;
    };
    let sending = false;
    async function refresh(body, target) {
        if (sending) return;
        sending = true;
        const label = target?.textContent;
        const controls = target ? [...document.querySelectorAll("#claim:enabled, #answers button:enabled")] : [];
        let updated = false;
        if (target) {
            controls.forEach(b => b.disabled = true);
            target.setAttribute("aria-busy","true");
            target.textContent = body.action === "quiz" ? "Checking answer…" : "Checking in…";
        }
        try {
            const response = await fetch("/api/customer/rewards", body ? {
                method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
            } : {cache:"no-store"});
            if (response.status === 401) {
                el("guest").hidden = false;
                el("notice").textContent = "";
                return;
            }
            const data = await response.json();
            if (!response.ok) throw Error(data.detail || "Please reload your rewards.");
            sessionStorage.removeItem("invite");
            sessionStorage.removeItem("returnRewards");
            el("notice").textContent = "";
            el("panel").hidden = el("jump").hidden = false;
            render(data);
            updated = true;
            document.dispatchEvent(new CustomEvent("ramjicart:rewards-ads", {detail: !!data.ads}));
        } catch (error) {
            el("notice").textContent = error.message;
        } finally {
            sending = false;
            target?.removeAttribute("aria-busy");
            if (target && !updated) {
                target.textContent = label;
                controls.forEach(b => b.disabled = false);
            }
        }
    }

    function render(d) {
        el("balance").textContent = d.balance.toLocaleString("en-IN");
        el("rate").textContent = d.block+" coins = ₹"+d.value+" off · Minimum ₹"+d.minimum;
        const streak = !d.checked && d.streak === 7 ? 0 : d.streak;
        el("week").replaceChildren(...d.weekly.map((amount,i) => {
            const day = node("span","Day "+(i+1));
            day.append(node("b",i < streak ? "✓" : "+"+amount));
            if (i < streak) day.className = "done";
            return day;
        }));
        el("claim").disabled = d.checked;
        el("claim").textContent = d.checked ? "Checked in today ✓" : "Check in · +"+d.weekly[streak]+" coins";
        el("claim").onclick = () => refresh({action:"check"}, el("claim"));
        el("quizTitle").textContent = "Quiz of the day · "+d.quizCoins+" coins";
        el("question").textContent = d.quiz?.question || "No quiz scheduled today";
        el("answers").replaceChildren();
        if (d.answered) {
            el("answers").textContent = d.correct ? "Correct! Come back tomorrow." : "Good try! Play again tomorrow.";
        } else if (d.quiz) {
            d.quiz.options.forEach((answer,i) => {
                const button = node("button",answer);
                button.onclick = () => refresh({action:"quiz",quiz:d.quiz.id,answer:"ABC"[i]}, button);
                el("answers").append(button);
            });
        }
        el("invite").hidden = !d.code;
        const [join,play,buy,min,welcome,cap] = d.invite;
        el("terms").textContent = [
            "Invite a new customer to play the daily quiz.",
            join && "+"+join+" coins on signup.",
            play && "+"+play+" on their first quiz.",
            buy && "+"+buy+" on their first completed order of ₹"+min+" or more.",
            welcome && "They get "+welcome+" welcome coins.",
            "Up to "+cap+" new referrals per day."
        ].filter(Boolean).join(" ");
        const url = location.origin+"/rewards?ref="+d.code;
        const text = "Mere saath Ramjicart par aaj ka quiz khelo!";
        el("link").value = url;
        el("whatsapp").href = "https://wa.me/?text="+encodeURIComponent(text+" "+url);
        el("stats").textContent = d.referrals+" joined · "+d.earned+" referral coins";
        el("copy").onclick = async () => {
            try { await navigator.clipboard.writeText(url); el("copy").textContent = "Copied ✓"; }
            catch { el("link").select(); el("stats").textContent = "Copy the selected link."; }
        };
        el("share").hidden = !navigator.share;
        el("share").onclick = () => navigator.share({text,url}).catch(()=>{});
        el("tickets").replaceChildren();
        if (!d.offers.length) el("tickets").textContent = "No current coupons. Check back soon.";
        for (const offer of d.offers) {
            const card = node("article",offer.private ? "ONLY FOR YOU" : "PUBLIC OFFER");
            card.className = "ticket"+(offer.private ? " private" : "");
            card.append(node("h2",offer.free_delivery ? "Free delivery" : "₹"+offer.rupees+" off"),
                node("p","Minimum ₹"+offer.minimum_order+(offer.expires ? " · Until "+offer.expires : "")),
                node("b",offer.code));
            const use = node("a","Apply at checkout →");
            use.href = "checkout.html?coupon="+encodeURIComponent(offer.code);
            card.append(use);
            el("tickets").append(card);
        }
    }

    async function shop() {
        const categories = [["Groceries","groceries","50% 1%"],["Fast Food","fast-food","99% 1%"],
            ["Fruits","fruits","50% 46.5%"],["Veggies","vegetables","99% 46.5%"]];
        for (const [name,slug,pos] of categories) {
            const a = node("a",name);
            a.href = "category.html?slug="+slug;
            const img = node("span","");
            img.style.backgroundPosition = pos;
            a.prepend(img);
            el("cats").append(a);
        }
        try {
            const response = await fetch("/api/customer/foods/popular");
            const foods = await response.json();
            if (!Array.isArray(foods) || !foods.length) return;
            el("foods").replaceChildren(...foods.slice(0,4).map(food => {
                const a = node("a",food.name+" · ₹"+food.price);
                a.href = "product.html?id="+encodeURIComponent(food.id);
                const img = new Image();
                img.alt = "";
                img.src = RamjicartImageViewer.source(food,"images/food-placeholder.svg");
                a.prepend(img);
                return a;
            }));
        } catch { el("foods").firstElementChild.textContent = "Browse food on the homepage →"; }
    }
    refresh();
    shop();
    window.addEventListener("pageshow",e=>{ if(e.persisted) location.reload(); });
})();