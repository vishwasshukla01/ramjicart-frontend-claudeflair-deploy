window.setupCustomerLogin = function (form, run, show, finish) {
    const auth = window.RamjicartAuth;
    const byId = id => document.getElementById(id);
    const panel = document.createElement("section");
    panel.id = "waSteps";
    panel.innerHTML = `
        <h2 tabindex="-1">Login or sign up</h2>
        <div data-step="start">
            <button type="button" id="waStart">Continue with WhatsApp</button>
            <div id="googleSlot"></div>
        </div>
        <div data-step="phone">
            <label for="waMobile">WhatsApp number (+91)</label>
            <input id="waMobile" type="tel" autocomplete="tel-national" inputmode="numeric" placeholder="10-digit mobile number">
            <p>We'll send a login code on WhatsApp.</p>
            <button type="button" id="waSend">Send WhatsApp code</button>
        </div>
        <div data-step="code">
            <p id="waTarget"></p>
            <label for="waCode">6-digit code</label>
            <input id="waCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">
            <button type="button" id="waVerify">Verify &amp; continue</button>
            <button type="button" class="quiet" id="waResend">Resend code</button>
            <button type="button" class="quiet" id="waChange">Change number</button>
        </div>
        <div data-step="gmail">
            <p>Confirm your Gmail to finish setup. Already registered? Choose your original Gmail.</p>
            <button type="button" id="waGoogle">Verify Gmail with Google</button>
        </div>
        <div data-step="profile">
            <p id="waIdentity"></p>
            <label for="waName">Full name</label>
            <input id="waName" autocomplete="name" maxlength="150">
            <label class="consent"><input type="checkbox" id="waTerms"> I agree to the <a href="/terms.html" target="_blank" rel="noopener">Terms</a> and <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</label>
            <button type="button" id="waComplete">Finish &amp; continue</button>
        </div>
        <button type="button" class="quiet" id="waBack">Back to sign in</button>`;
    const google = byId("googleLoginButton");
    google.before(panel);
    byId("googleSlot").append(google);
    form.querySelector(".registration-link").hidden = true;
    const mobile = byId("waMobile"), code = byId("waCode"), resend = byId("waResend");
    const title = panel.querySelector("h2");
    const titles = {start:"Login or sign up", phone:"Your mobile number", code:"Check WhatsApp",
        gmail:"Link your Gmail", profile:"Complete your profile"};
    let step, identity, ticket, phone, until = 0, timer;
    const key = "rc.pendingWhatsApp";
    function countdown() {
        clearTimeout(timer);
        const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
        resend.disabled = !!left || form.hasAttribute("aria-busy");
        resend.textContent = left ? "Resend in " + String(Math.floor(left/60)).padStart(2,"0") + ":" +
            String(left%60).padStart(2,"0") : "Resend code";
        if (left && step === "code") timer = setTimeout(countdown, 1000);
    }
    function go(next) {
        step = next;
        title.textContent = titles[next];
        for (const el of panel.querySelectorAll("[data-step]")) el.hidden = el.dataset.step !== next;
        byId("waBack").hidden = next === "start";
        show("");
        if (next === "code") {
            byId("waTarget").textContent = "Code for +91 " + phone + " - valid for 10 minutes.";
            countdown();
        }
        if (next !== "start") title.focus();
    }
    function clearPending() { try { sessionStorage.removeItem(key); } catch {} }
    function start() {
        clearPending();
        identity = ticket = null;
        code.value = byId("waName").value = "";
        byId("waTerms").checked = false;
        go("start");
    }
    async function post(path, data) {
        const response = await auth.customerPost(path, data);
        const result = await response.json();
        if (!response.ok && !result.retryAfter) throw new Error(result.message || result.detail || "Please retry.");
        return result;
    }
    function confirmProfile() {
        byId("waIdentity").textContent = identity.email + " / +91 " + phone;
        byId("waName").value = identity.displayName || "";
        go("profile");
    }
    function checkGmail(user) {
        if (!user?.email?.toLowerCase().endsWith("@gmail.com")) throw new Error("Please choose a Gmail account.");
        identity = user;
    }
    async function send() {
        phone = mobile.value.replace(/[\s-]/g,"").replace(/^(?:\+91|91)(?=\d{10}$)/,"");
        if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("Enter a valid Indian mobile number.");
        const data = await post("/api/auth/whatsapp/send", {mobile:phone});
        until = Date.now() + data.retryAfter * 1000;
        try { sessionStorage.setItem(key, JSON.stringify({phone,until,expires:until+300000})); } catch {}
        code.value = "";
        go("code");
        if (data.detail) show(data.detail);
    }
    function submit() {
        if (step === "phone") run("Sending code...", send);
        if (step === "code") run("Verifying...", async () => {
            if (!/^\d{6}$/.test(code.value)) throw new Error("Enter the six digits from WhatsApp.");
            const data = await post("/api/auth/login", {mobile:phone, otp:code.value, googleEmail:identity?.email || ''});
            clearPending();
            code.value = "";
            if (data.ticket) {
                ticket = data.ticket;
                if (identity) confirmProfile(); else go("gmail");
                return;
            }
            if (!data.authenticated) throw new Error("Session unavailable. Please sign in again.");
            if (!data.redirect || data.redirect === "/") {
                try { if (sessionStorage.getItem("returnRewards")) return "rewards.html"; } catch {}
            }
            return data.redirect || "index.html";
        });
        if (step === "profile") run("Saving...", async () => {
            const fullname = byId("waName").value.trim();
            if (!fullname || !byId("waTerms").checked) throw new Error("Enter your name and accept the terms.");
            const response = await auth.customerPost("/api/auth/register", {
                fullname, mobile:phone, ticket, firebaseIdToken:identity.firebaseIdToken,
                referral:sessionStorage.getItem("invite") || "", terms:true
            });
            return finish(response, false);
        });
    }
    form.addEventListener("submit", event => {
        event.preventDefault();
        event.stopImmediatePropagation();
        submit();
    },true);
    panel.addEventListener("keydown", event => {
        if (event.key === "Enter" && event.target.matches("input:not([type=checkbox])")) {
            event.preventDefault();
            submit();
        }
    });
    byId("waBack").onclick = start;
    byId("waStart").onclick = byId("waChange").onclick = () => go("phone");
    byId("waSend").onclick = byId("waVerify").onclick = byId("waComplete").onclick = submit;
    resend.onclick = () => { if (Date.now() >= until) run("Sending code...", send); };
    byId("waGoogle").onclick = () => run("Checking Gmail...", async () => {
        checkGmail(await auth.startGoogleSignIn());
        confirmProfile();
    });
    go("start");
    try {
        const saved = JSON.parse(sessionStorage.getItem(key));
        if (saved?.expires > Date.now() && /^[6-9]\d{9}$/.test(saved.phone)) {
            mobile.value = phone = saved.phone;
            until = saved.until;
            go("code");
        }
    } catch {}
    return {
        countdown,
        googleSignup(user) {
            checkGmail(user);
            go("phone");
        }
    };
};
