(() => {
    "use strict";
    const byId = id => document.getElementById(id);
    const form = byId("loginForm");
    const partner = !!byId("partnerHeading");
    const ads = !partner && new URLSearchParams(location.search).get("ads") === "1";
    if (ads) {
        const join = form.querySelector('a[href="register.html"]');
        if (join) join.href = "register.html?ads=1";
    }
    const driver = partner && new URLSearchParams(location.search).get("partner") === "delivery";
    const role = driver ? "delivery_partner" : partner ? "restaurant" : "customer";
    const home = driver ? "resturentdeliverypage.html" : partner ? "resturenthomepage.html" : "index.html";
    const root = partner ? form.closest("main") : form;
    const email = form.querySelector('input[type="email"]');
    const password = byId(partner ? "loginPassword" : "loginpassword");
    const message = byId("loginMessage");
    message.setAttribute("role", "status");
    if (driver) {
        document.title = "Delivery partner login | Ramjicart";
        byId("partnerHeading").textContent = "Delivery partner login";
        byId("partnerJoin").hidden = true;
        byId("partnerSwitch").href = "resturentloginpage.html";
        byId("partnerSwitch").textContent = "Restaurant login";
    }

    let steps;
    let busy = false;
    let restore = [];
    function unlock() {
        for (const reset of restore) reset();
        restore = [];
        busy = false;
        form.removeAttribute("aria-busy");
        steps?.countdown();
    }
    function show(text, kind = "") {
        message.className = kind;
        message.textContent = text;
    }
    async function run(label, work) {
        if (busy) return;
        busy = true;
        let leaving = false;
        try {
            form.setAttribute("aria-busy","true");
            for (const el of root.querySelectorAll("input:enabled,button:enabled")) {
                el.disabled = true;
                restore.push(() => { el.disabled = false; });
            }
            for (const link of root.querySelectorAll("a[href]")) {
                const href = link.getAttribute("href");
                link.removeAttribute("href");
                link.setAttribute("aria-disabled", "true");
                restore.push(() => {
                    link.setAttribute("href", href);
                    link.removeAttribute("aria-disabled");
                });
            }
            show(label);
            const next = await work();
            if (next) {
                show("Signed in. Opening your page…", "success-message");
                location.replace(ads && !next.startsWith("register.html") ? "ads.html" : next);
                leaving = true;
            }
        } catch (error) {
            const errors = {
                "auth/popup-closed-by-user": "Google sign-in cancelled. You can try again.",
                "auth/cancelled-popup-request": "Google sign-in cancelled. Please retry.",
                "auth/popup-blocked": "Allow popups to sign in with Google.",
                "auth/invalid-credential": partner ? "Check your email and password or use Google sign-in." : "Please try Google sign-in again."
            };
            show(errors[error.code] || error.message || "Sign-in failed. Please try again.", "error-message");
        } finally {
            if (!leaving) unlock();
        }
    }
    async function finish(response, google) {
        if (!response) { show(""); return; }
        const data = await response.json();
        if (google && !partner && response.status === 404 &&
                String(data.message).includes("No account is registered")) {
            const identity = await RamjicartAuth.currentGoogleIdentity();
            if (steps) return steps.googleSignup(identity);
            if (!identity) throw new Error("Google session expired. Try again.");
            return ads ? "register.html?google=1&ads=1" : "register.html?google=1";
        }
        if (!response.ok) throw new Error(data.message || "Sign-in failed. Please try again.");
        if (!partner && (!data.redirect || data.redirect === "/")) {
            try { if (sessionStorage.getItem("returnRewards")) return "rewards.html"; } catch {}
        }
        return data.redirect || home;
    }
    form.addEventListener("submit", event => {
        event.preventDefault();
        if (!partner || busy) return;
        const credentials = { email: email.value.trim(), password: password.value, expectedRole: role };
        if (!credentials.email || !credentials.password) return show("Enter your email and password.", "error-message");
        run("Signing in…", async () => finish(await RamjicartAuth.login(credentials), false));
    });
    byId("googleLoginButton").addEventListener("click", () =>
        run("Signing in with Google…", async () => finish(await RamjicartAuth.loginWithGoogle(role), true)));
    if (partner) root.querySelector("#forgotPassword, .forgot-password").addEventListener("click", event => {
        event.preventDefault();
        if (busy) return;
        if (!email.value.trim()) return show("Enter your email address first.", "error-message");
        run("Sending reset email…", async () => {
            await RamjicartAuth.sendPasswordResetEmail(email.value.trim());
            show("Password reset email sent. Check your inbox.", "success-message");
        });
    });
    window.addEventListener("pageshow", event => {
        if (event.persisted) { unlock(); show(""); }
    });
    run("Checking sign-in…", async () => {
        if (!partner && window.setupCustomerLogin && (await RamjicartAuth.clientConfig()).whatsappLogin) {
            steps = window.setupCustomerLogin(form, run, show, finish);
        }
        return finish(await RamjicartAuth.completeGoogleRedirectLogin(), true);
    });
})();
