window.paymentUI = (() => {
    let loading;
    function preload() {
        if (window.Cashfree) return Promise.resolve(true);
        if (!loading) loading = new Promise(resolve => {
            const script = document.createElement("script");
            const timer = setTimeout(finish, 15000);
            function finish() {
                clearTimeout(timer);
                script.onload = script.onerror = null;
                if (!window.Cashfree) {
                    script.remove();
                    loading = null;
                }
                resolve(Boolean(window.Cashfree));
            }
            script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
            script.onload = script.onerror = finish;
            document.head.append(script);
        });
        return loading;
    }
    function start(button, label = "Preparing payment…", prepare = true) {
        if (prepare) preload();
        const panel = document.createElement("div");
        panel.className = "rc-payment-progress";
        panel.setAttribute("role", "status");
        panel.textContent = label;
        document.body.append(panel);
        const timer = setTimeout(() => panel.textContent = "Still connecting… Please wait here.", 6000);
        const disabled = button?.disabled;
        if (button) button.disabled = true;
        return () => {
            clearTimeout(timer);
            panel.remove();
            if (button) button.disabled = disabled;
        };
    }
    async function open(result) {
        if (!await preload()) throw Error("Cashfree unavailable. Check payment status before trying again.");
        const outcome = await window.Cashfree({mode:result.cashfreeMode}).checkout({
            paymentSessionId:result.paymentSessionId, redirectTarget:"_self"
        });
        if (outcome?.error) throw Error("Check payment status before retrying.");
    }
    return {start, open, preload};
})();
