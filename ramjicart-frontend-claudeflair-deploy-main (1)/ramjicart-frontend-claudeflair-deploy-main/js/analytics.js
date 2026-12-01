(function () {
    "use strict";

    const MEASUREMENT_ID = "G-0736PKCEL5";

    function safePageUrl(value) {
        try {
            const url = new URL(value, window.location.origin);
            return url.origin + url.pathname;
        } catch (error) {
            return window.location.origin + window.location.pathname;
        }
    }

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
        window.dataLayer.push(arguments);
    };
    window.gtag("js", new Date());

    const pageLocation = safePageUrl(window.location.href);
    const pageReferrer = document.referrer ? safePageUrl(document.referrer) : "";
    window.gtag("config", MEASUREMENT_ID, {
        send_page_view: false,
        page_location: pageLocation,
        page_referrer: pageReferrer
    });
    window.gtag("event", "page_view", {
        page_location: pageLocation,
        page_referrer: pageReferrer
    });

    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id="
        + encodeURIComponent(MEASUREMENT_ID);
    document.head.appendChild(script);
})();
