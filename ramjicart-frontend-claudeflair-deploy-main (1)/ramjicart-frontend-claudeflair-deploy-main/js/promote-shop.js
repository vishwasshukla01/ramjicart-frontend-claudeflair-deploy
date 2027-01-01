(() => {
    const get = id => document.getElementById(id);
    const form = get("campaign"), notice = get("notice");
    const money = p => "₹" + (p/100).toFixed(2);
    let busy = false, rate, prices;
    const file = get("coverFile"), photo = get("coverImage"), tools = get("coverTools");
    let savedCover = "", preview = "";
    function coverMessage(text, error=false) {
        get("coverStatus").textContent = text;
        get("coverStatus").classList.toggle("error", error);
    }
    function showCover() {
        const source = preview || savedCover;
        get("coverPanel").classList.toggle("has-cover", !!source);
        get("coverFrame").hidden = !source;
        if (source) photo.src = source;
        else photo.removeAttribute("src");
        get("chooseCover").hidden = !!preview;
        get("chooseCover").textContent = savedCover ? "Change photo" : "Add cover photo";
        get("removeCover").hidden = !savedCover || !!preview;
        get("saveCover").hidden = get("cancelCover").hidden = !preview;
        get("saveCover").disabled = true;
    }
    function clearPreview() {
        if (preview) URL.revokeObjectURL(preview);
        preview = "";
        file.value = "";
    }
    photo.onload = () => {
        if (!preview || photo.src !== preview) return;
        if (photo.naturalHeight * photo.naturalWidth > 16000000) {
            clearPreview();
            showCover();
            coverMessage("Choose a photo up to 16 megapixels.", true);
            return;
        }
        get("saveCover").disabled = false;
        coverMessage("Preview only. Save to update your dashboard.");
    };
    photo.onerror = () => {
        if (preview) {
            clearPreview();
            showCover();
            coverMessage("Cannot read this photo. Choose another image.", true);
        } else {
            get("coverPanel").classList.remove("has-cover");
            get("coverFrame").hidden = true;
            coverMessage("Could not load your saved photo.", true);
        }
    };
    get("chooseCover").onclick = () => file.click();
    file.onchange = () => {
        const image = file.files[0];
        if (!image) return;
        if (!["image/jpeg","image/png","image/webp"].includes(image.type) || image.size > 2097152) {
            file.value = "";
            coverMessage("Choose a JPG, PNG or WebP up to 2 MB.", true);
            return;
        }
        preview = URL.createObjectURL(image);
        showCover();
    };
    get("cancelCover").onclick = () => {
        clearPreview();
        showCover();
        coverMessage("");
    };
    async function updateCover(remove) {
        if (busy || (!remove && !preview)) return;
        if (remove && !confirm("Remove your dashboard cover photo?")) return;
        busy = true;
        tools.inert = true;
        coverMessage(remove ? "Removing photo…" : "Saving photo…");
        try {
            const payload = new FormData();
            payload.set("action",remove ? "remove_cover" : "cover");
            if (!remove) payload.set("cover",file.files[0]);
            const data = await request(payload);
            if (typeof data.coverUrl !== "string") throw Error("Photo could not be saved.");
            savedCover = data.coverUrl;
            clearPreview();
            showCover();
            coverMessage(remove ? "Photo removed." : "Photo saved.");
        } catch (error) {
            coverMessage(error.message, true);
        } finally {
            tools.inert = false;
            busy = false;
        }
    }
    get("saveCover").onclick = () => updateCover(false);
    get("removeCover").onclick = () => updateCover(true);
    function estimate() {
        const fields = form.elements;
        if (!prices) return;
        rate = prices[fields.placement.value];
        fields.daily.max = fields.budget.value;
        const max = Math.floor(fields.daily.value*100/rate);
        fields.viewLimit.max = max;
        const limit = Number(fields.viewLimit.value || max);
        get("estimate").textContent = (limit > max ? "Lower your viewer limit or raise the daily budget. " :
            "Daily cap: " + limit + " viewers · " + money(limit*rate) + ". ") + money(rate) + " per qualifying viewer per business per day. Up to " +
            Math.floor(fields.budget.value*100/rate) + " paid views. At least half the banner must be visible for one continuous second.";
    }
    form.oninput = estimate;
    const business = get("business");
    get("locate").onclick = () => {
        const status = get("locationStatus");
        const fail = () => { status.textContent = "Location unavailable. Enter coordinates manually."; };
        if (!navigator.geolocation) return fail();
        status.textContent = "Finding location…";
        navigator.geolocation.getCurrentPosition(({coords}) => {
            business.elements.latitude.value = coords.latitude.toFixed(6);
            business.elements.longitude.value = coords.longitude.toFixed(6);
            status.textContent = "Check the coordinates before saving.";
        }, fail, {timeout:12000,enableHighAccuracy:true});
    };
    business.onsubmit = event => {
        event.preventDefault();
        const payload = new FormData(business);
        if (payload.get("logo")?.size > 2097152) {
            notice.textContent = "Choose an image under 2 MB.";
            notice.scrollIntoView();
            return;
        }
        payload.set("action","register");
        run(payload);
    };
    function draw(data) {
        get("welcome").hidden = true;
        get("shop").textContent = data.shop || "Set up your business";
        business.hidden = !data.register;
        if (data.register) {
            business.elements.phone.value = (data.phone || "").replace(/\D/g,"").slice(-10);
            return;
        }
        tools.hidden = typeof data.coverUrl !== "string";
        if (!tools.hidden && !preview) {
            savedCover = data.coverUrl;
            showCover();
        }
        get("historyTitle").hidden = false;
        if (data.independent) {
            get("campaignTitle").textContent = "Promote your business";
            get("restaurantOptions").hidden = true;
            get("businessOptions").hidden = false;
            form.elements.headline.required = true;
            destination = data.website;
            format.querySelector('[value="link"]').disabled = !destination;
        } else {
            get("back").href = "resturenthomepage.html";
            get("back").textContent = "Back to shop";
        }
        prices = {standard:data.rate,order:data.orderRate,hero:data.orderRate};
        const choices = form.elements.placement.options;
        choices[0].textContent = "Home & Rewards · " + money(data.rate) + "/view";
        choices[2].textContent = 'Premium · Home slider · ' + money(data.orderRate) + '/view';
        choices[2].disabled = choices[1].disabled = !data.orderRate;
        choices[1].textContent = "Premium · Order confirmation · " + money(data.orderRate) + "/view";
        get("shop").textContent = data.shop;
        form.hidden = !data.campaignMedia;
        if (form.hidden) notice.textContent = "Campaign uploads are being upgraded. Please try again later.";
        estimate();
        const list = get("list");
        list.textContent = data.campaigns.length ? "" : "No campaigns yet.";
        for (const ad of data.campaigns) {
            const card = document.createElement("article");
            function add(tag, text) {
                const el = document.createElement(tag);
                el.textContent = text;
                card.append(el);
                return el;
            }
            function action(key, text) {
                add("button",text).onclick = event => run({action:key,id:ad.id}, event.currentTarget);
            }
            add("small", "#" + ad.id + " · " + ad.radius + " km");
            add("small", ad.hero ? "Premium · Home slider" : ad.premium ? "Premium · Order confirmation" : "Home & Rewards");
            add("h3", ad.headline);
            add("small", ({photo:"Photo only", link:"Photo + link", carousel:"Carousel", video:"Video"})[ad.mediaKind] || "Classic banner");
            add("b", !ad.approved ? "Disabled by owner" : !ad.paid ? "Awaiting payment" :
                ad.paused ? "Paused" : ad.budget-ad.spent < ad.rate ? "Complete" : ad.todayViews >= Math.floor(ad.daily/ad.rate) ? "Daily limit reached" : "Active");
            add("p", ad.views + " paid views · " + money(ad.rate) + " each");
            add("p", money(ad.spent) + " spent of " + money(ad.budget) + " · daily limit " + money(ad.daily));
            if (!ad.approved) continue;
            const cap = Math.floor(ad.daily/ad.rate);
            add("p", "Today: " + ad.todayViews + " paid viewers · daily cap " + cap);
            const edit = add("form", "");
            const label = document.createElement("label");
            label.textContent = "Unique viewers per day";
            const input = document.createElement("input");
            Object.assign(input,{type:"number",min:1,max:Math.floor(ad.budget/ad.rate),required:true,value:cap});
            const save = document.createElement("button");
            input.oninput = () => save.textContent = "Set daily cap · " + money(input.value*ad.rate);
            input.oninput();
            label.append(input);
            edit.append(label,save);
            edit.onsubmit = e => {
                e.preventDefault();
                run({action:"limit",id:ad.id,viewLimit:input.value});
            };
            if (!ad.paid) {
                if (data.enabled) {
                    paymentUI.preload();
                    action("pay","Pay " + money(ad.budget) + " via Cashfree");
                    action("verify","Check payment");
                } else add("p","Payments are currently disabled.");
            } else if (ad.spent + ad.rate <= ad.budget) {
                action(ad.paused ? "resume" : "pause", ad.paused ? "Resume" : "Pause");
            }
            list.append(card);
        }
    }
    async function request(data) {
        const response = await fetch("/api/advertiser/panel", data instanceof FormData ? {method:"POST",body:data} : data ? {method:"POST",
            headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)} : undefined);
        const result = await response.json();
        if (!response.ok) throw Error(result.message || result.detail || "Please refresh and try again.");
        return result;
    }
    async function run(data, button) {
        if (busy) return;
        busy = true;
        const stop = ["subscribe","pay","verify"].includes(data?.action)
            ? paymentUI.start(button, data.action === "verify" ? "Checking payment status…" : "Preparing payment…", data.action !== "verify")
            : null;
        notice.textContent = "Please wait…";
        try {
            let result = await request(data);
            if (result.paymentSessionId) {
                await paymentUI.open(result);
                return;
            }
            notice.textContent = "";
            if ("paid" in result) {
                notice.textContent = result.paid ? "Payment confirmed." : "Payment not confirmed. Check again before retrying.";
                result = await request();
            }
            draw(result);
            if (data instanceof FormData && data.get("action") === "create") {
                configureMedia();
                get("list").scrollIntoView();
            }
        } catch (error) {
            notice.textContent = error.message;
            notice.scrollIntoView();
            if (form.hidden && data) await request().then(draw).catch(() => {});
        } finally { stop?.(); busy = false; }
    }
    const format = get("mediaKind"), upload = get("mediaFiles"), previewBox = get("creativePreview");
    let filesReady = false, previewUrls = [], destination = "";
    function clearMedia() {
        filesReady = false;
        previewBox.firstChild?.stop?.();
        previewBox.replaceChildren();
        previewUrls.forEach(url=>URL.revokeObjectURL(url));
        previewUrls = [];
    }
    function configureMedia() {
        clearMedia();
        upload.value = "";
        const kind = format.value;
        upload.multiple = kind === "carousel";
        upload.accept = kind === "video" ? "video/mp4" : "image/jpeg,image/png,image/webp";
        get("mediaHint").textContent = kind === "video" ? "H.264 MP4 · up to 30 seconds, 10 MB · AAC audio or silent" :
            (upload.multiple ? "Choose 2–5 photos" : "Choose one photo") + " · JPG, PNG or WebP · up to 2 MB each";
        get("destination").textContent = kind === "link" ? (destination ? "Visit website → "+destination : "Opens your restaurant menu") : "No destination link";
    }
    format.onchange = configureMedia;
    upload.onchange = async () => {
        clearMedia();
        const files = Array.from(upload.files);
        if (!files.length) return;
        if ((upload.multiple ? files.length<2 || files.length>5 : files.length!==1) ||
            files.some(file=>file.size > (format.value==="video"?10:2)*1048576)) {
            previewBox.textContent = get("mediaHint").textContent;
            return;
        }
        previewUrls = files.map(file=>URL.createObjectURL(file));
        const card = campaignCard({mediaKind:format.value,media:previewUrls,shop:get("shop").textContent,
            headline:form.elements.headline.value || "Ad preview",website:destination},true);
        previewBox.append(card);
        try {
            await card.ready;
            if (!card.isConnected) return;
            card.start();
            filesReady = true;
        } catch {
            if (card.isConnected) {
                clearMedia();
                previewBox.textContent = "Cannot play or display this file. " + get("mediaHint").textContent;
            }
        }
    };
    configureMedia();
    form.onsubmit = e => {
        e.preventDefault();
        if (busy) return;
        if (!filesReady) {
            notice.textContent = "Wait for a valid media preview before creating the campaign.";
            upload.focus();
            return;
        }
        const data = new FormData(form);
        if (!data.get("viewLimit")) data.delete("viewLimit");
        data.set("action","create");
        data.set("rate",rate);
        run(data);
    };
    const id = new URLSearchParams(location.search).get("verify");
    if (!RamjicartAPI.signedIn()) { get("welcome").hidden = false; return; }
    run(id ? {action:"verify",id} : null);
})();